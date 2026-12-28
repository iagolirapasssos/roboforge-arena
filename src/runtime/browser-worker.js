// Robot programs run in a Web Worker of their own.
import RobotWorker from './worker.js?worker';
import { useWorker } from './match.js';

useWorker(() => new RobotWorker());
