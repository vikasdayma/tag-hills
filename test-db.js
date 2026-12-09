const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgresql://postgres:postgrespassword@172.26.28.132:5432/univer_test_db',
});

client.connect()
  .then(() => {
    console.log('PostgreSQL direct connection SUCCESSFUL!');
    return client.query('SELECT NOW() as current_time');
  })
  .then((res) => {
    console.log('DB Time:', res.rows[0].current_time);
    return client.end();
  })
  .catch((err) => {
    console.error('PostgreSQL direct connection FAILED:', err.message);
    process.exit(1);
  });
