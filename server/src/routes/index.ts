import { Router } from 'express';
import settingsRouter from './settings';
import phasesRouter from './phases';
import sessionsRouter from './sessions';
import journalRouter from './journal';
import projectsRouter from './projects';
import resourcesRouter from './resources';
import filesRouter from './files';
import statsRouter from './stats';
import backupRouter from './backup';

const router = Router();

router.use('/settings', settingsRouter);
router.use('/phases', phasesRouter);
router.use('/sessions', sessionsRouter);
router.use('/journal', journalRouter);
router.use('/projects', projectsRouter);
router.use('/resources', resourcesRouter);
router.use('/files', filesRouter);
router.use('/stats', statsRouter);
router.use('/backup', backupRouter);

export default router;
