import type { HeroId } from '../contracts/types';
import type { SceneModel, SceneSpecter } from './sceneModel';

/** A bot with a hero. A bot with no Specter yet is not drawn: the rail lists it instead. */
export type DrawnSpecter = SceneSpecter & { heroId: HeroId; specterName: string };
export const isDrawn = (specter: SceneSpecter): specter is DrawnSpecter => specter.heroId !== null && specter.specterName !== null;

/** The model both renderers place and draw: every enemy, and only the Bots that have a hero. */
export type DrawnModel = Omit<SceneModel, 'specters'> & { specters: DrawnSpecter[] };
export const drawnModelOf = (model: SceneModel): DrawnModel => ({ ...model, specters: model.specters.filter(isDrawn) });
