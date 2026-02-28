import Phaser from 'phaser';
import './style.css';
import { GameScene } from './scenes/GameScene';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Missing #app container');
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: app,
  width: 1980,
  height: 2380,
  backgroundColor: '#e7f1df',
  scene: [GameScene],
  input: {
    activePointers: 3,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
