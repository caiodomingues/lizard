# Character: the hand-written test arm. What the engine asks of a game besides its folders (Engine/Docs/projects.md):
# its name, the scene it opens with (a file of scenes/) and where the camera starts.

import Base
import ../../Engine/Source/Runtime/Engine/Scene/camera.bend as Cam

def name() -> String: "Character"

def main() -> String: "Character"

def camera() -> Cam.Cam: Cam.close_up()
