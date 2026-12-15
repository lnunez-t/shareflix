// Point d'entrée Vercel : une fonction unique qui sert toute l'API Express.
// Le code TypeScript est compilé dans dist/ par « npm run build » (voir vercel.json).
import { createApp } from "../dist/app.js";

export default createApp();
