import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import serverless from 'serverless-http';
import transitRoutes from '../../backend/src/routes/transit.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ZTransit India API (Netlify Serverless)',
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

// Also handle requests stripped to root by Netlify redirect
app.use('/.netlify/functions/api', transitRoutes);

app.use((err, _req, res, _next) => {
  console.error('[ZTransit Netlify Error]', err.message);
  res.status(502).json({
    error: err.message || 'Upstream transit API error'
  });
});

export const handler = serverless(app);
