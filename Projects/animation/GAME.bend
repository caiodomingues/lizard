# Animation: the mannequin, to try the animation library on. What the engine asks of a game besides its folders (Engine/Docs/projects.md):
# its name, the scene it opens with (a file of scenes/) and where the camera starts.

import Base
import ../../Engine/Source/Runtime/Engine/Scene/camera.bend as Cam

def name() -> String: "Animation"

def main() -> String: "Animation"

def camera() -> Cam.Cam: Cam.close_up()
