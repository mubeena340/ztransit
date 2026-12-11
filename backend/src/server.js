import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import transitRoutes from './routes/transit.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ZTransit India API',
    timestamp: new Date().toISOString(),
    integrations: {
      overpass: 'active (keyless)',
      nominatim: 'active (keyless)',
      osrm: 'active (keyless)',
      transitland: process.env.TRANSITLAND_API_KEY ? 'active (key configured)' : 'optional (no key)',
      delhiOtd: process.env.DELHI_OTD_API_KEY ? 'active (key configured)' : 'optional (no key)'
    }
  });
});

app.use('/api', transitRoutes);

app.use((err, _req, res, _next) => {
  console.error('[ZTransit Error]', err.message);
  res.status(502).json({
    error: err.message || 'Upstream transit API error',
    hint: 'Public OpenStreetMap/OSRM APIs can occasionally rate-limit or time out. Please retry in a few seconds.'
  });
});

app.listen(PORT, () => {
  console.log(`ZTransit backend listening on http://localhost:${PORT}`);
});
