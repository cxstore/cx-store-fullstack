const crypto = require('crypto');

/**
 * CX STORE — FamGateway v2.0 Production Payment Service (UPI India Only)
 * Base URL: https://famgateway.in
 */
class FamGatewayService {
  constructor() {
    this.baseUrl = (process.env.FAMGATEWAY_BASE_URL || 'https://famgateway.in').replace(/\/$/, '');
    this.apiKey = process.env.FAMGATEWAY_API_KEY || '';
    const cleanUrl = (u) => String(u || '').trim().replace(/^["']|["']$/g, '').replace(/^(FRONTEND_URL|APP_BASE_URL)=/i, '').trim().replace(/\/$/, '');
    this.appBaseUrl = cleanUrl(process.env.APP_BASE_URL || 'http://localhost:3000');
    this.frontendUrl = cleanUrl((process.env.FRONTEND_URL || this.appBaseUrl).split(',')[0]);
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  assertConfigured() {
    if (!this.isConfigured()) {
      const err = new Error('FAMGATEWAY_API_KEY is not configured in environment variables.');
      err.code = 'FAMGATEWAY_NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }
  }

  async createOrder({ amountInr, customerName, customerEmail, customerPhone, redirectUrl, webhookUrl }) {
    this.assertConfigured();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${this.baseUrl}/api/create-order`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.apiKey
        },
        body: JSON.stringify({
          api_key: this.apiKey,
          amount: Number(amountInr),
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          redirect_url: redirectUrl || `${this.frontendUrl}/#purchases`,
          webhook_url: webhookUrl || `${this.appBaseUrl}/api/payments/webhook`
        })
      });
      const json = await res.json();
      if (!res.ok || json.status !== 'success' || !json.data) {
        const err = new Error(json.message || `FamGateway create-order failed (HTTP ${res.status})`);
        err.code = 'FAMGATEWAY_CREATE_FAILED';
        err.statusCode = 502;
        throw err;
      }
      return {
        famOrderId: json.data.order_id,
        qrUrl: json.data.qr_url,
        checkoutUrl: json.data.checkout_url,
        upiId: json.data.upi_id,
        upiIntent: json.data.upi_intent,
        payableAmount: Number(json.data.payable_amount || json.data.amount || amountInr),
        expiresAtIst: json.data.expires_at_ist
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async verifyOrder(famOrderId) {
    this.assertConfigured();
    const url = `${this.baseUrl}/api/verify-order.php?api_key=${encodeURIComponent(this.apiKey)}&order_id=${encodeURIComponent(famOrderId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      const data = await res.json();
      if (!res.ok) {
        const err = new Error(`FamGateway verify-order failed (HTTP ${res.status})`);
        err.code = 'FAMGATEWAY_VERIFY_FAILED';
        err.statusCode = 502;
        throw err;
      }
      const rawStatus = String(data.status || (data.data && data.data.status) || 'pending').toLowerCase();
      const payload = data.data || data;
      return {
        status: rawStatus === 'success' || rawStatus === 'paid' ? 'PAID' : (rawStatus === 'expired' ? 'EXPIRED' : 'PENDING'),
        orderId: payload.order_id || famOrderId,
        amountInr: Number(payload.amount || payload.payable_amount || 0),
        transactionId: payload.transaction_id || payload.utr || null,
        utr: payload.utr || null,
        senderName: payload.sender_name || null,
        raw: data
      };
    } finally {
      clearTimeout(timer);
    }
  }

  verifyWebhookSignature(rawBodyBuffer, signatureHeader) {
    if (!this.apiKey || !signatureHeader || !rawBodyBuffer) return false;
    const expected = crypto.createHmac('sha256', this.apiKey).update(rawBodyBuffer).digest('hex');
    const provided = String(signatureHeader).trim();
    if (expected.length !== provided.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
    } catch (_e) {
      return false;
    }
  }
}

module.exports = new FamGatewayService();
