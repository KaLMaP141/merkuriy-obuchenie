/** Получение хеша пароля для database/seed.sql: npm run seed:hash -- <пароль> */
import { hashPassword } from '../src/auth/password';

const password = process.argv[2];
if (!password) {
  console.error('Использование: npm run seed:hash -- <пароль>');
  process.exit(1);
}
console.log(hashPassword(password));
