const bcrypt = require('bcryptjs');
const plain = process.argv[2];
if (!plain || plain.length < 8) {
  console.error('Usage: npm run hash-password -- "YourStrongPassword123" (min 8 chars)');
  process.exit(1);
}
console.log('\nCopy into Render Env / .env as ADMIN_PASSWORD_HASH:\n');
console.log(bcrypt.hashSync(plain, 12));
