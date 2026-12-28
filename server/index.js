const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { initializeSchema, ensureAdminAccount } = require('./bootstrap');

const app = express();

const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
app.set('trust proxy', Number.isInteger(trustedProxyHops) && trustedProxyHops >= 0 ? trustedProxyHops : 1);
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/interview', require('./routes/interview'));
app.use('/api/dsa', require('./routes/dsa'));
app.use('/api/resume', require('./routes/resume'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/materials', require('./routes/materials'));

app.get('/api/status', (req, res) => {
  res.json({ message: "Backend and DB are running smoothly!" });
});

const PORT = process.env.PORT || 5000;

initializeSchema()
  .then(() => ensureAdminAccount())
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize backend services:', error.message);
    process.exit(1);
  });
