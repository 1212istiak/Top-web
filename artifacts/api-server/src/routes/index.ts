import { Router, type IRouter } from "express";
import healthRouter from "./health";
import youtubeViewsRouter from "./youtube-views";
import episodesRouter from "./episodes";
import commentsRouter from "./comments";
import reactionsRouter from "./reactions";
import settingsRouter from "./settings";
import trailerRouter from "./trailer";
import voiceArtistsRouter from "./voice-artists";
import adminRouter from "./admin";
import rockyRouter from "./rocky";
import rockyPublishRouter from "./rocky-publish";
import rockyTtsRouter from "./rocky-tts";
import rockyDecisionRouter from "./rocky-decision";
import jerinRouter from "./jerin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(youtubeViewsRouter); // before episodesRouter so "/episodes/youtube-views" is not read as an id
router.use(episodesRouter);
router.use(commentsRouter);
router.use(reactionsRouter);
router.use(settingsRouter);
router.use(trailerRouter);
router.use(voiceArtistsRouter);
router.use(adminRouter);
router.use(rockyRouter);
router.use(rockyPublishRouter);
router.use(rockyTtsRouter);
router.use(rockyDecisionRouter);
router.use(jerinRouter);

export default router;
