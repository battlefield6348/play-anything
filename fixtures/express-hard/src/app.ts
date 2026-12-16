import express from 'express';
import { config } from './config';
import { jobs } from './controllers/jobs';
import { asyncHandler } from './lib/async-handler';
import { registerListeners } from './listeners';
import { loadPlugin } from './plugins';
import { jobsRouter } from './routes/jobs';

export const app = express();

registerListeners();
for (const name of config.plugins) loadPlugin(name);

app.use(express.json());
app.get(config.base + '/status', asyncHandler(jobs.status));
app.get(`${config.base}/outline/:id`, jobs.outline);
app.use('/queue', jobsRouter);
if (config.extraRoutes) app.use('/extra', require(config.extraRoutes));
