# Arena: the engine's test of attached scripts. What the engine asks of a game besides its folders (Engine/Docs/projects.md):
# its name, the scene it opens with (a file of scenes/) and where the camera starts.

import Base
import ../../Engine/Source/Runtime/Engine/Scene/camera.bend as Cam

def name() -> String: "Arena"

def main() -> String: "Arena"

def camera() -> Cam.Cam: Cam.start()
