import nora from './assets/justu-nora-scene.webp';
import elias from './assets/justu-elias-scene.webp';
import liam from './assets/justu-liam-scene.webp';
import noah from './assets/justu-noah-scene.webp';
import mateo from './assets/justu-mateo-scene.webp';
import james from './assets/justu-james-scene.webp';
import theo from './assets/justu-theo-scene.webp';
import luca from './assets/justu-luca-scene.webp';
import kai from './assets/justu-kai-scene.webp';
import arjun from './assets/justu-arjun-scene.webp';
import daniel from './assets/justu-daniel-scene.webp';
import ben from './assets/justu-ben-scene.webp';
import ava from './assets/justu-ava-scene.webp';
import chloe from './assets/justu-chloe-scene.webp';
import zoe from './assets/justu-zoe-scene.webp';
import isabella from './assets/justu-isabella-scene.webp';
import sophie from './assets/justu-sophie-scene.webp';
import maya from './assets/justu-maya-scene.webp';
import emma from './assets/justu-emma-scene.webp';
import lucia from './assets/justu-lucia-scene.webp';
import grace from './assets/justu-grace-scene.webp';
import ruby from './assets/justu-ruby-scene.webp';
import nova from './assets/justu-nova-scene.webp';
import jax from './assets/justu-jax-scene.webp';
import willow from './assets/justu-willow-scene.webp';
import rowan from './assets/justu-rowan-scene.webp';
import skye from './assets/justu-skye-scene.webp';
import orion from './assets/justu-orion-scene.webp';
import echo from './assets/justu-echo-scene.webp';
import atlas from './assets/justu-atlas-scene.webp';
import { portraitForKey } from './portrait';

// Keep calibrated chat/voice faces in portrait.ts unchanged.
const scenes: Record<string, string> = {
  nora, elias, liam, noah, mateo, james, theo, luca, kai, arjun, daniel, ben,
  ava, chloe, zoe, isabella, sophie, maya, emma, lucia, grace, ruby,
  nova, jax, willow, rowan, skye, orion, echo, atlas,
};
export const sceneForKey = (key: string) => scenes[key] ?? portraitForKey(key).src;
