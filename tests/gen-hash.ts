import bcrypt from "bcryptjs";

async function run() {
  const hash = await bcrypt.hash("admin123", 12);
  console.log("EXACT_HASH_START:" + hash + ":EXACT_HASH_END");
  const check = await bcrypt.compare("admin123", hash);
  console.log("VERIFIED_SELF_CHECK:", check);
  process.exit(0);
}

run();
