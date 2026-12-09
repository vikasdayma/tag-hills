import bcrypt from 'bcryptjs';

const hash = '$2a$12$p54An4Ul.YRnnb.F84Kd9ORMOVe.8B52x3xdRd4boasiP6xMDu0DC';
const candidates = ['admin@123', 'Admin@1234', 'password', 'admin123', 'admin', 'Admin123!', 'changeme', 'admin@1234', 'admin!', 'Admin@123'];

async function test() {
  for (const pwd of candidates) {
    const ok = await bcrypt.compare(pwd, hash);
    if (ok) console.log('MATCH:', pwd);
    else console.log('no match:', pwd);
  }
  process.exit(0);
}

test();
