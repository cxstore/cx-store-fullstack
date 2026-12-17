const express = require('express');
const pool = require('../db/pool');
const famGateway = require('../services/famGatewayService');

const router = express.Router();

async function finalizeFamGatewayPayment({ orderId, amountInr, transactionId, utr, senderName, eventKey, rawPayload }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM orders WHERE order_id = $1 FOR UPDATE', [orderId]);
    if (!rows.length) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
    const fresh = rows[0];
    if (fresh.status === 'PAID') {
      await client.query('COMMIT');
      return { order: fresh, alreadyProcessed: true };
    }
    if (Math.round(Number(amountInr)) !== Math.round(Number(fresh.total_inr))) {
      throw Object.assign(new Error(`Amount mismatch: expected ₹${fresh.total_inr}, got ₹${amountInr}`), { statusCode: 400 });
    }
    const dedupe = eventKey || `fg:${fresh.order_id}:${utr || transactionId}`;
    const ev = await client.query('SELECT id FROM payment_events WHERE event_key = $1', [dedupe]);
    if (ev.rows.length) {
      await client.query('COMMIT');
      return { order: fresh, alreadyProcessed: true };
    }

    await client.query(
      `INSERT INTO payment_events (event_key, order_id, transaction_id, amount_inr, status, raw_payload)
       VALUES ($1, $2, $3, $4, 'PAID', $5)`,
      [dedupe, fresh.order_id, utr || transactionId || null, Number(amountInr), JSON.stringify(rawPayload || {})]
    );
    const { rows: updated } = await client.query(
      `UPDATE orders SET status = 'PAID', transaction_id = $1, utr = $2, sender_name = $3, verified_at = NOW()
       WHERE order_id = $4 AND status != 'PAID' RETURNING *`,
      [transactionId || utr || null, utr || null, senderName || null, fresh.order_id]
    );
    const { rows: items } = await client.query('SELECT product_id, qty FROM order_items WHERE order_id = $1', [fresh.order_id]);
    for (const it of items) {
      await client.query('UPDATE products SET sales = sales + $1 WHERE id = $2', [it.qty, it.product_id]);
    }
    await client.query('COMMIT');
    return { order: updated[0] || fresh, alreadyProcessed: false };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

router.post('/create', async (req, res, next) => {
  try {
    const { orderId } = req.body || {};
    const { rows } = await pool.query('SELECT * FROM orders WHERE order_id = $1', [orderId]);
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    const order = rows[0];
    if (order.status === 'PAID') return res.json({ orderId, status: 'PAID' });

    const fg = await famGateway.createOrder({
      amountInr: order.total_inr,
      customerName: order.customer_name,
      customerEmail: order.customer_email,
      customerPhone: order.customer_phone
    });
    await pool.query(
      `UPDATE orders SET famgateway_order_id = $1, famgateway_qr_url = $2, famgateway_checkout_url = $3, famgateway_upi_intent = $4
       WHERE order_id = $5`,
      [fg.famOrderId, fg.qrUrl, fg.checkoutUrl, fg.upiIntent, order.order_id]
    );
    res.json({
      orderId: order.order_id,
      famOrderId: fg.famOrderId,
      qrUrl: fg.qrUrl,
      checkoutUrl: fg.checkoutUrl,
      upiIntent: fg.upiIntent,
      amountInr: order.total_inr,
      expiresAtIst: fg.expiresAtIst
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:orderId/status', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM orders WHERE order_id = $1', [req.params.orderId]);
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    const order = rows[0];
    if (order.status === 'PAID') return res.json({ orderId: order.order_id, status: 'PAID', utr: order.utr, verifiedAt: order.verified_at });
    if (order.payment_method === 'CRYPTO') return res.json({ orderId: order.order_id, status: order.status, transactionId: order.transaction_id });
    if (!order.famgateway_order_id) return res.status(400).json({ error: 'FamGateway session not created for this order yet.' });

    const verified = await famGateway.verifyOrder(order.famgateway_order_id);
    if (verified.status === 'PAID') {
      const result = await finalizeFamGatewayPayment({
        orderId: order.order_id,
        amountInr: verified.amountInr,
        transactionId: verified.transactionId,
        utr: verified.utr,
        senderName: verified.senderName,
        eventKey: `verify:${order.order_id}:${verified.utr || verified.transactionId}`,
        rawPayload: verified.raw
      });
      return res.json({ orderId: result.order.order_id, status: result.order.status, utr: result.order.utr, verifiedAt: result.order.verified_at });
    }
    if (verified.status === 'EXPIRED') {
      await pool.query("UPDATE orders SET status = 'EXPIRED' WHERE order_id = $1 AND status = 'PENDING_PAYMENT'", [order.order_id]);
      return res.json({ orderId: order.order_id, status: 'EXPIRED' });
    }
    res.json({ orderId: order.order_id, status: order.status });
  } catch (err) {
    next(err);
  }
});

router.post('/webhook', async (req, res, next) => {
  try {
    const sig = req.headers['x-famgateway-signature'];
    if (!famGateway.verifyWebhookSignature(req.rawBody, sig)) {
      return res.status(401).json({ error: 'Invalid X-FamGateway-Signature' });
    }
    const body = req.body || {};
    if (body.event !== 'payment.success') return res.status(200).json({ status: 'ignored' });

    const { rows } = await pool.query('SELECT * FROM orders WHERE famgateway_order_id = $1 OR order_id = $1', [body.order_id]);
    if (!rows.length) return res.status(404).json({ error: 'Matching CX STORE order not found' });

    const result = await finalizeFamGatewayPayment({
      orderId: rows[0].order_id,
      amountInr: Number(body.amount || body.payable_amount),
      transactionId: body.transaction_id || body.utr,
      utr: body.utr,
      senderName: body.sender_name,
      eventKey: `webhook:${body.order_id}:${body.utr || body.transaction_id}`,
      rawPayload: body
    });
    res.status(200).json({ status: 'processed', alreadyProcessed: result.alreadyProcessed });
  } catch (err) {
    next(err);
  }
});

router.post('/crypto/submit-tx', async (req, res, next) => {
  try {
    const { orderId, txHash } = req.body || {};
    if (!orderId || !txHash || String(txHash).trim().length < 16) {
      return res.status(400).json({ error: 'Valid orderId and BSC transaction hash (txHash) are required.' });
    }
    const { rows } = await pool.query("SELECT * FROM orders WHERE order_id = $1 AND payment_method = 'CRYPTO'", [orderId]);
    if (!rows.length) return res.status(404).json({ error: 'Crypto order not found' });
    if (rows[0].status === 'PAID') return res.json({ orderId, status: 'PAID' });

    await pool.query(
      "UPDATE orders SET transaction_id = $1, status = 'PENDING_CRYPTO_VERIFICATION' WHERE order_id = $2",
      [String(txHash).trim(), orderId]
    );
    res.json({ orderId, status: 'PENDING_CRYPTO_VERIFICATION', txHash: String(txHash).trim() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
