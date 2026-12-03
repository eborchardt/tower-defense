# Browser game on plain Canvas 2D, no engine

The game runs in the browser using TypeScript and the plain Canvas 2D API. It does not use Unity, Godot, or a WebGL library such as PixiJS. The art is procedural vector geometry with glow, which Canvas 2D draws fast enough for a few hundred entities at 60 FPS. Skipping an engine keeps the game install-free and the toolchain small (Vite + TypeScript). Moving to an engine later would mean rewriting the whole rendering layer.

## Considered Options

- **PixiJS (WebGL)**: needed only if entity counts reach the thousands or the game needs shaders.
- **Unity or Godot**: heavier tooling and a separate build step for the web, with nothing this scope needs in return.
