import type { InjectionKey } from "vue";

export type ClearSceneHandler = () => Promise<boolean>;

export const CLEAR_SCENE_KEY: InjectionKey<ClearSceneHandler> = Symbol("clear-scene");
