// Boots the game in the browser. For now it shows an empty sea filling the
// window; the presentation layer (src/presentation) will add the scenes.

import Phaser from 'phaser';

const seaDeepColour = '#1f5f6b';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: seaDeepColour,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [],
});
