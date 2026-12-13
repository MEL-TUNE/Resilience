# 3d.html が読み込む部品（そのままの写し）

3d.html（3D の立ち絵・VRM）だけが、VRM を使うときに読み込みます。index.html・obs.html・rec.html は読み込みません。
どれも中身は変えていません。ライセンスはそれぞれのフォルダの LICENSE（どちらも MIT）です。

| フォルダ | 中身 | 版 | 元 |
| --- | --- | --- | --- |
| three/ | three.module.js・three.core.js（three.js 本体）、addons/loaders/GLTFLoader.js、addons/utils/BufferGeometryUtils.js・SkeletonUtils.js | r186（0.186.0） | github.com/mrdoob/three.js のタグ r186 |
| three-vrm/ | three-vrm.module.min.js | 3.6.1 | github.com/pixiv/three-vrm の gh-pages（packages/three-vrm/lib） |
| three-vrm-animation/ | three-vrm-animation.module.min.js（VRM の動きのファイル .vrma を読む。0.13.1） | 3.6.1 | 同じ gh-pages（packages/three-vrm-animation/lib） |

3d.html の importmap が `three`・`three/addons/`・`@pixiv/three-vrm`・`@pixiv/three-vrm-animation` をここへ向けます（build.py の HEAD_3D）。
顔の読み取り（MediaPipe Tasks Vision 0.10.35 と face_landmarker.task）はここに置かず、使うときに jsdelivr と Google の配信元から読み込みます。
three.js と three-vrm を新しい版にするときは、両方の組み合わせ（three-vrm の例が使っている three の版）をそろえてください。
