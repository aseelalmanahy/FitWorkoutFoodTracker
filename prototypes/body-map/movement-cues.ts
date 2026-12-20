/**
 * PROTOTYPE, DRAFT WORDING. Written for this prototype, one short set per existing movement pattern, to show where
 * instructions would go. Nobody qualified has reviewed it, and the owner hasn't decided who owns such content (open
 * decision PS-Q11), so none of this may go into the app as it is. It gives no medical or injury advice.
 */
import type { Pattern } from "@/lib/movement-patterns";

export const MOVEMENT_CUES: Record<Pattern, { steps: string[]; mistake: string }> = {
  horizontal_press: { steps: ["Set your shoulder blades back and down.", "Lower under control to the chest.", "Press until the arms are straight."], mistake: "Letting the shoulders roll forward at the bottom." },
  incline_press: { steps: ["Set the bench to a low or moderate incline.", "Lower to the upper chest with the forearms upright.", "Press up without shrugging."], mistake: "Setting the bench so steep that it becomes a shoulder press." },
  chest_fly: { steps: ["Keep a small, fixed bend in the elbows.", "Open the arms until you feel a comfortable stretch.", "Bring the hands together in an arc."], mistake: "Bending the elbows more and turning it into a press." },
  vertical_press: { steps: ["Start with the hands at shoulder height.", "Brace the trunk.", "Press overhead, then lower under control."], mistake: "Leaning back to finish the rep." },
  dip: { steps: ["Support yourself with straight arms.", "Lower by bending the elbows, to a depth you control.", "Press back up to straight arms."], mistake: "Dropping quickly into the bottom position." },
  vertical_pull: { steps: ["Start with the arms long.", "Pull the elbows down towards your sides.", "Return slowly to a full reach."], mistake: "Swinging the body to start the pull." },
  horizontal_pull: { steps: ["Keep the trunk still.", "Pull the elbows back past your sides.", "Let the arms reach forward again under control."], mistake: "Using the lower back to move the weight." },
  hip_hinge: { steps: ["Soften the knees and push the hips back.", "Keep the weight close and the back in one position.", "Drive the hips forward to stand."], mistake: "Rounding the back to reach lower." },
  squat: { steps: ["Brace, with the whole foot on the floor.", "Bend the hips and knees together.", "Push the floor away to stand."], mistake: "Letting the heels lift." },
  single_leg: { steps: ["Take a stance you can balance in.", "Lower until the front leg does most of the work.", "Push through the whole front foot to rise."], mistake: "Pushing off the back leg." },
  knee_extension: { steps: ["Line your knees up with the machine's pivot.", "Straighten the knees smoothly.", "Lower slowly."], mistake: "Kicking the weight up." },
  knee_flexion: { steps: ["Line your knees up with the machine's pivot.", "Bend the knees as far as you can control.", "Return slowly to nearly straight."], mistake: "Lifting the hips to help." },
  hip_extension: { steps: ["Set the feet so the shins are upright at the top.", "Drive the hips up.", "Pause, then lower under control."], mistake: "Arching the lower back instead of extending the hips." },
  lateral_raise: { steps: ["Start with the arms at your sides.", "Raise out to the side to about shoulder height.", "Lower slowly."], mistake: "Swinging the weight up." },
  rear_delt: { steps: ["Keep the chest still.", "Move the upper arms out and back.", "Return under control."], mistake: "Turning it into a heavy row." },
  elbow_flexion: { steps: ["Keep the upper arms still.", "Bend the elbows fully.", "Lower to nearly straight arms."], mistake: "Swinging the trunk." },
  elbow_extension: { steps: ["Fix the upper arms in place.", "Straighten the elbows fully.", "Return slowly."], mistake: "Letting the upper arms drift to help." },
  calf_raise: { steps: ["Put the balls of the feet on the edge.", "Let the heels drop to a comfortable stretch.", "Rise as high as you can, then lower slowly."], mistake: "Bouncing out of the bottom." },
  trunk_flexion: { steps: ["Keep the hips still.", "Curl the ribs towards the pelvis, or the pelvis towards the ribs.", "Uncurl slowly."], mistake: "Pulling with the arms or the hip flexors alone." },
  anti_extension: { steps: ["Keep the ribs and pelvis in line.", "Breathe while you hold the position.", "Stop when you can't keep it."], mistake: "Letting the lower back sag." },
  hip_hinge_ballistic: { steps: ["Hinge and let the weight swing back.", "Snap the hips forward.", "Let the weight float, then hinge again."], mistake: "Lifting with the arms." },
  shoulder_extension: { steps: ["Keep the elbows almost straight.", "Pull the upper arms down in an arc.", "Return slowly to a full reach."], mistake: "Bending the elbows and using the triceps." },
  front_raise: { steps: ["Start with the arms by the thighs.", "Raise forward to about shoulder height.", "Lower slowly."], mistake: "Leaning back to lift." },
  hip_abduction: { steps: ["Keep the pelvis level.", "Move the leg away from the midline.", "Return slowly."], mistake: "Leaning the trunk to gain range." },
};
