# Android Performance Report

Status: debug APK 1.1.17 (versionCode 127) built after the marketplace source changes. No physical-device test has been performed.

Changes aimed at mid-range Android WebView devices:

- Three.js pixel ratio cap reduced from 2 to 1.5.
- Scene render loop now requests frames only while interaction/camera motion settles and pauses when the document is hidden.
- 3D scene draws at most 12 product meshes per shelf. HTML shelf labels are accessible and paginated separately; API catalogue pages are bounded to 100 items.
- Shared shelf materials remain shared and renderer-owned geometries/materials/textures are disposed on unmount.
- WebGL context failure continues to offer List mode.

No measured FPS, frame-time, GPU-memory, network, cold-start or APK-size result is available. No physical Android device was tested. KTX2/Basis, Draco/meshopt, LOD, remote asset caching/eviction and lifecycle tests remain incomplete. These changes are not a claim of a 30 or 60 FPS target being met.
