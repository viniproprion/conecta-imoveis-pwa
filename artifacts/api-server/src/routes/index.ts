import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import propertiesRouter from "./properties.js";
import adminRouter from "./admin.js";
import crmRouter from "./crm.js";
import agiosRouter from "./agios.js";
import settingsRouter from "./settings.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(settingsRouter);
router.use(propertiesRouter);
router.use(adminRouter);
router.use(crmRouter);
router.use(agiosRouter);

export default router;
