# Exercise catalogue: inventory, coverage and proposals

**Research proposal, not a feature.** Nothing here is in the app or its database. The tables are written from `prototypes/body-map/*.json` by `catalogue-report.cjs`, which refuses unknown muscles, duplicate names or aliases, and alternatives that don't exist. Sources, licences and rejected candidates are in [EXERCISE_SOURCES.md](EXERCISE_SOURCES.md).

**No qualified trainer or clinician has reviewed this.** The wording is original, and is a draft. Instructions were rejected for now in CR-0020 because nobody owns their content (open decision PS-Q11), so they stay here until that's decided.

## The library today

128 built-in exercises. Each has one muscle group and one kind of equipment. Secondary muscles, instructions, levels and aliases aren't stored.

- **By group:** Chest 18, Back 17, Quads 16, Shoulders 14, Core 12, Biceps 11, Triceps 10, Hamstrings 9, Glutes 8, Calves 5, Full body 4, Forearms 3, Other 1
- **By equipment:** Dumbbell 32, Machine 24, Barbell 23, Bodyweight 23, Cable 22, Other 2, Kettlebell 2
- **Patterns with one exercise, so no alternative to offer:** Dip, Knee extension, Ballistic hinge. **With no pattern:** Burpee, Dumbbell Thruster, Machine Hip Adduction, Medicine Ball Slam, Pallof Press, Reverse Wrist Curl, Russian Twist, Wrist Curl

## Coverage by muscle

How many exercises work each muscle mainly, or also. "Proposed" counts the 55 recommended additions only, not the 10 that need a decision. Emphases are parts of one muscle that an exercise leans towards; none isolates one.

| Muscle | Today: mainly | Today: also | Proposed: mainly | Proposed: also | Result |
|---|---|---|---|---|---|
| Chest | 23 | 2 | 3 | 1 | Covered |
|  Chest, upper emphasis | 5 | 2 | 0 | 0 | Covered |
|  Chest, middle emphasis | 9 | 0 | 0 | 0 | Covered |
|  Chest, lower emphasis | 2 | 0 | 2 | 0 | Thin now; improved |
| Serratus | 0 | 12 | 2 | 1 | Missing now; filled |
| Front delts | 9 | 24 | 2 | 6 | Covered |
| Side delts | 2 | 9 | 2 | 2 | Thin now; improved |
| Rear delts | 4 | 9 | 0 | 6 | Covered |
| Rotator cuff | 0 | 6 | 3 | 2 | Missing now; filled |
| Traps | 8 | 15 | 6 | 3 | Covered |
|  Traps, upper emphasis | 0 | 8 | 3 | 2 | Missing now; filled |
|  Traps, middle emphasis | 8 | 4 | 2 | 1 | Covered |
|  Traps, lower emphasis | 0 | 0 | 1 | 0 | Missing now; filled |
| Rhomboids | 0 | 16 | 0 | 2 | Only as a secondary muscle |
| Lats | 15 | 1 | 2 | 2 | Covered |
| Teres major | 0 | 6 | 0 | 0 | Only as a secondary muscle |
| Lower back | 4 | 15 | 4 | 6 | Covered |
| Biceps | 11 | 13 | 1 | 4 | Covered |
| Brachialis | 3 | 21 | 1 | 3 | Covered |
| Brachioradialis | 1 | 11 | 1 | 2 | Thin now; improved |
| Triceps | 10 | 25 | 0 | 4 | Covered |
| Forearm flexors and grip | 1 | 9 | 2 | 7 | Thin now; improved |
| Forearm extensors | 1 | 1 | 2 | 2 | Thin now; improved |
| Abs | 10 | 3 | 6 | 2 | Covered |
| Obliques | 3 | 11 | 7 | 7 | Covered |
| Deep abs | 2 | 3 | 0 | 3 | Thin |
| Hip flexors | 2 | 4 | 3 | 1 | Thin now; improved |
| Quads | 20 | 1 | 5 | 3 | Covered |
| Inner thighs | 1 | 16 | 3 | 3 | Thin now; improved |
| Glutes | 29 | 4 | 11 | 5 | Covered |
| Side glutes (abductors) | 2 | 8 | 3 | 6 | Thin now; improved |
| Hamstrings | 12 | 13 | 5 | 8 | Covered |
| Calves | 4 | 5 | 1 | 2 | Covered |
| Soleus | 5 | 0 | 2 | 0 | Covered |
| Shins | 0 | 0 | 2 | 0 | Missing now; filled |

The internal obliques, and the deeper lower-back stabilizers such as the multifidus, are counted with the obliques and the lower back, because exercises don't separate them.

## Recommended additions (55)

**P1 (22):** Barbell Shrug, Dumbbell Shrug, Prone Dumbbell Y Raise, Chest-Supported Dumbbell Row, Cable External Rotation, Side-Lying Dumbbell External Rotation, Push-Up Plus, Back Extension, Cable Hip Flexion, Hanging Knee Raise, Crunch, Tibialis Raise, Dumbbell Seated Calf Raise, Copenhagen Adduction, Cable Hip Adduction, Dumbbell Side Lunge, Side-Lying Hip Abduction, Pelvic Drop, Cable Woodchop, Kettlebell Clean, Kettlebell Shoulder Press, Kettlebell Deadlift.

**P2 (26):** Cable Internal Rotation, Lying Dumbbell Serratus Punch, Decline Dumbbell Fly, Decline Machine Chest Press, Machine Lateral Raise, Zottman Curl, Cable Reverse Curl, Wrist Roller, Dumbbell Wrist Curl, Dumbbell Reverse Wrist Curl, Machine Back Extension, Prone Back Extension, Captain's Chair Knee Raise, Bodyweight Standing Calf Raise, Side-Lying Hip Adduction, Lateral Step-Up, Machine Torso Rotation, Dumbbell Side Bend, Stability Ball Rollout, Turkish Get-Up, Kettlebell Row, Belt Squat, Barbell Lunge, Bodyweight Reverse Lunge, Single-Leg Glute Bridge, Glute-Ham Raise.

**P3 (7):** Barbell Upright Row, Reverse Hyperextension, Sit-Up, Tib Bar Raise, Side Plank Hip Abduction, Stir the Pot, Kettlebell Snatch.

The product review advises starting with 10 to 15 of these, not all of them.

## Need a decision first (10)

The app records repetitions and weight. It can't record time, distance or a band honestly, and CR-0020 postponed all three.

| Exercise | Measured in | Why it waits |
|---|---|---|
| Dumbbell Scaption Raise | reps | Blocked by the variant rule: it could be read as an angle variant of the lateral raise. It trains the supraspinatus, so the owner should choose between a record and an alias. |
| Dead Hang | time | Not a duplicate: the library has no grip exercise. Blocked because it is measured in seconds. The evidence is from climbers hanging from finger holds. |
| Plate Pinch Hold | time | A thumb and finger pinch, unlike any bar hold. Blocked because it is measured in seconds. The source is a coaching article. |
| Farmer's Carry | distance | Not a duplicate: no carry exists. Blocked because it is measured in distance or time. |
| Suitcase Carry | distance | One-sided, so the trunk resists side bending, unlike the two-handed carry. Blocked because it is measured in distance or time. |
| Band Hip Flexion | reps | A trial supports band training for hip flexor strength. Blocked because a band has no honest load in kg. |
| Lateral Band Walk | reps | Not a duplicate, and one study reported very high side glute activity. Blocked because a band has no honest load in kg. |
| Side Plank | time | One side works at a time, so it isn't the plank. Already postponed because it is measured in seconds. |
| Abdominal Hollowing | time | The only candidate aimed mainly at the deep abs. Blocked because it is a timed hold with no load. |
| Hollow Body Hold | time | A face-up hold that no built-in has. Already postponed because it is measured in seconds. The review covers the similar V-sit, not this hold. |

## Every proposal

### P1

#### Barbell Shrug

- **Aliases:** BB Shrug
- **Mainly works:** Traps (upper). **Also works:** Forearm flexors and grip
- **Equipment:** Barbell. **Pattern:** shrug (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** The library has no shrug, and no exercise that mainly trains the upper traps.
- **How (draft):** Stand tall and hold the bar in front of your thighs. Lift both shoulders straight up towards your ears. Pause for a moment at the top. Lower slowly until your shoulders are fully down.
- **Common mistakes (draft):** Rolling the shoulders in circles; Bending the elbows to lift the bar; Bouncing the weight with the knees. **Care (draft):** Use a load you can lower under control. Stop if you feel sharp pain.
- **Alternatives:** Dumbbell Shrug (proposed)
- **Sources:** [Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles (Ekstrom, 2003)](https://pubmed.ncbi.nlm.nih.gov/12774999/)

#### Dumbbell Shrug

- **Aliases:** DB Shrug
- **Mainly works:** Traps (upper). **Also works:** Forearm flexors and grip
- **Equipment:** Dumbbell. **Pattern:** shrug (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** No shrug exists. Different equipment from the barbell shrug.
- **How (draft):** Stand tall with a dumbbell at each side. Lift your shoulders straight up as high as you can. Hold the top for a moment. Lower slowly to the start.
- **Common mistakes (draft):** Pushing the head forward; Using half the range because the load is too heavy. **Care (draft):** Keep your neck relaxed and look ahead. Stop if you feel sharp pain.
- **Alternatives:** Barbell Shrug (proposed)
- **Sources:** [Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles (Ekstrom, 2003)](https://pubmed.ncbi.nlm.nih.gov/12774999/)

#### Prone Dumbbell Y Raise

- **Aliases:** Incline Dumbbell Y Raise, Prone Y Raise
- **Mainly works:** Traps (lower). **Also works:** Rear delts, Rotator cuff
- **Equipment:** Dumbbell. **Pattern:** None. **Level:** intermediate. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** The arms go overhead in line with the lower trap fibres. Rear delt flies go straight out to the side.
- **How (draft):** Lie face down on a low incline bench with light dumbbells hanging down. Point your thumbs up. Raise your arms up and out so your body makes a Y shape. Stop in line with your body, then lower slowly.
- **Common mistakes (draft):** Shrugging towards the ears; Swinging the weights up; Going too heavy. **Care (draft):** Start very light. Stay in a range that is comfortable for your shoulders.
- **Alternatives:** Rear Delt Fly, Reverse Pec Deck, Face Pull
- **Sources:** [Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles (Ekstrom, 2003)](https://pubmed.ncbi.nlm.nih.gov/12774999/); [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/)

#### Chest-Supported Dumbbell Row

- **Aliases:** Incline Dumbbell Row, Incline Bench Dumbbell Row
- **Mainly works:** Lats, Traps (middle). **Also works:** Rhomboids, Rear delts, Side delts, Biceps, Brachialis
- **Equipment:** Dumbbell. **Pattern:** Row. **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing Chest-Supported Row is a machine. This one uses two dumbbells and a bench.
- **How (draft):** Lie with your chest on an incline bench, a dumbbell in each hand. Let your arms hang straight down. Pull your elbows up and back. Squeeze your shoulder blades, then lower slowly.
- **Common mistakes (draft):** Lifting the chest off the bench; Jerking the weight up; Shrugging while pulling. **Care (draft):** Set the bench firmly before you lie down. Stop if you feel sharp pain.
- **Alternatives:** Chest-Supported Row, One-Arm Dumbbell Row, Seated Cable Row, Inverted Row
- **Sources:** [ACE ProSource: Dynamite Delts: ACE Research Identifies Top Shoulder Exercises](https://www.acefitness.org/continuing-education/prosource/september-2014/4972/dynamite-delts-ace-research-identifies-top-shoulder-exercises/); [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/)

#### Cable External Rotation

- **Aliases:** Standing Cable External Rotation
- **Mainly works:** Rotator cuff. **Also works:** Rear delts
- **Equipment:** Cable. **Pattern:** shoulder external rotation (new). **Level:** beginner. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** Nothing in the library trains shoulder rotation.
- **How (draft):** Set the pulley at elbow height and stand side-on to it. Hold the handle with the far hand, elbow bent and tucked to your side. Turn your forearm outwards away from the machine. Return slowly across your body.
- **Common mistakes (draft):** Letting the elbow drift away from the side; Turning the whole body; Using too much weight. **Care (draft):** Use a light load and slow reps. Stop if you feel sharp pain.
- **Alternatives:** Side-Lying Dumbbell External Rotation (proposed), Face Pull
- **Sources:** [Electromyographic analysis of the rotator cuff and deltoid musculature during common shoulder external rotation exercises (Reinold, 2004)](https://pubmed.ncbi.nlm.nih.gov/15296366/); [Electromyographic Analysis of the Shoulder Girdle Musculature During External Rotation Exercises (Alizadehkhaiyat, 2015)](https://pubmed.ncbi.nlm.nih.gov/26740950/)

#### Side-Lying Dumbbell External Rotation

- **Aliases:** Side-Lying External Rotation
- **Mainly works:** Rotator cuff. **Also works:** Rear delts, Traps (middle)
- **Equipment:** Dumbbell. **Pattern:** shoulder external rotation (new). **Level:** beginner. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** Nothing in the library trains shoulder rotation. Different equipment and position from the cable version.
- **How (draft):** Lie on your side with a light dumbbell in your top hand. Bend that elbow to a right angle and rest it on your side. Turn your forearm up towards the ceiling. Lower slowly.
- **Common mistakes (draft):** Lifting the elbow off the body; Rolling the body backwards; Rushing the lowering. **Care (draft):** Start with a very light dumbbell. Stop if you feel sharp pain.
- **Alternatives:** Cable External Rotation (proposed), Face Pull
- **Sources:** [Electromyographic analysis of the rotator cuff and deltoid musculature during common shoulder external rotation exercises (Reinold, 2004)](https://pubmed.ncbi.nlm.nih.gov/15296366/); [Electromyographic Analysis of the Shoulder Girdle Musculature During External Rotation Exercises (Alizadehkhaiyat, 2015)](https://pubmed.ncbi.nlm.nih.gov/26740950/); [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/)

#### Push-Up Plus

- **Aliases:** Scapular Push-Up Plus
- **Mainly works:** Serratus, Chest. **Also works:** Triceps, Front delts
- **Equipment:** Bodyweight. **Pattern:** scapular protraction (new). **Level:** beginner. **Group in the app:** Chest. **Measured in:** reps
- **Already in the library:** no
- **Why:** The added shoulder-blade push is the trained movement, and a push-up doesn't ask for it. The library has nothing aimed at the serratus.
- **How (draft):** Start in a push-up position with your body in a straight line. Do a normal push-up. At the top, push the floor away so your shoulder blades spread apart. Let them come back together, then start the next rep.
- **Common mistakes (draft):** Skipping the extra push at the top; Letting the hips sag; Rounding only the neck. **Care (draft):** Do it on your knees if you lose the straight line. Stop if you feel sharp pain.
- **Alternatives:** Lying Dumbbell Serratus Punch (proposed), Push-Up
- **Sources:** [Relative balance of serratus anterior and upper trapezius muscle activity during push-up exercises (Ludewig, 2004)](https://pubmed.ncbi.nlm.nih.gov/14977678/); [Serratus anterior muscle activity during selected rehabilitation exercises (Decker, 1999)](https://pubmed.ncbi.nlm.nih.gov/10569366/)

#### Back Extension

- **Aliases:** Hyperextension, 45-Degree Back Extension, Roman Chair Back Extension
- **Mainly works:** Lower back, Glutes. **Also works:** Hamstrings
- **Equipment:** Bodyweight, needs a back extension bench. **Pattern:** back extension (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** No back extension exists, and the lower back is only trained through deadlifts and hinges.
- **How (draft):** Set the pad just below your hip crease and hook your feet in. Cross your arms on your chest. Lower your upper body with a straight back. Lift until your body is in one line.
- **Common mistakes (draft):** Arching hard past straight; Swinging up; Setting the pad too high. **Care (draft):** Move slowly and stop in a straight line. Hold a plate only once bodyweight is easy.
- **Alternatives:** Machine Back Extension (proposed), Prone Back Extension (proposed), Reverse Hyperextension (proposed), Good Morning
- **Sources:** [Comparison of Muscle Activity in Three Single-Joint, Hip Extension Exercises in Resistance-Trained Women (Andersen, 2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8057707/); [Electromyographical Differences Between the Hyperextension and Reverse-Hyperextension (Cuthbert, 2021)](https://pubmed.ncbi.nlm.nih.gov/34027916/)

#### Cable Hip Flexion

- **Aliases:** Standing Cable Hip Flexion, Cable Knee Raise
- **Mainly works:** Hip flexors. **Also works:** Abs
- **Equipment:** Cable. **Pattern:** hip flexion (new). **Level:** beginner. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** Only leg raises load the hip flexors today, and those are filed as abdominal exercises. The sources cover standing hip flexion and band training, not the cable itself.
- **How (draft):** Fix an ankle strap to a low pulley and stand facing away from it. Hold on to something steady. Lift your knee up and forward to about hip height. Lower slowly.
- **Common mistakes (draft):** Leaning back to lift; Swinging the leg; Turning the hips. **Care (draft):** Hold a stable support throughout. Stop if you feel sharp pain.
- **Alternatives:** Hanging Knee Raise (proposed), Captain's Chair Knee Raise (proposed), Band Hip Flexion (proposed)
- **Sources:** [Hip Flexor Muscle Activation During Common Rehabilitation and Strength Exercises (Juan, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11546833/); [Large strengthening effect of a hip-flexor training programme: a randomized controlled trial (Thorborg, 2016)](https://pubmed.ncbi.nlm.nih.gov/25796586/)

#### Hanging Knee Raise

- **Aliases:** Hanging Knee Tuck
- **Mainly works:** Abs, Hip flexors. **Also works:** Obliques, Forearm flexors and grip
- **Equipment:** Bodyweight. **Pattern:** Trunk flexion. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** The knees stay bent, so it is clearly easier than the straight-leg built-in, and mixing the two would blur one history.
- **How (draft):** Hang from a bar with straight arms. Bend your knees and lift them towards your chest. Curl your hips up a little at the top. Lower slowly without swinging.
- **Common mistakes (draft):** Swinging to get the knees up; Only lifting the thighs; Dropping the legs. **Care (draft):** Use a box to reach the bar. Stop before your grip fails.
- **Alternatives:** Hanging Leg Raise, Lying Leg Raise, Reverse Crunch
- **Sources:** [Electromyographic analysis of traditional and nontraditional abdominal exercises: implications for rehabilitation and training (Escamilla, 2006)](https://pubmed.ncbi.nlm.nih.gov/16649890/)

#### Crunch

- **Aliases:** Abdominal Crunch, Floor Crunch, Ab Crunch
- **Mainly works:** Abs. **Also works:** Obliques
- **Equipment:** Bodyweight. **Pattern:** Trunk flexion. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** The basic floor crunch is missing. Only cable, decline, reverse and bicycle versions exist.
- **How (draft):** Lie on your back with your knees bent. Place your hands lightly by your ears or on your chest. Curl your shoulder blades off the floor. Lower slowly.
- **Common mistakes (draft):** Pulling on the neck; Sitting all the way up; Rushing the reps. **Care (draft):** Keep your neck relaxed. Stop if you feel sharp pain.
- **Alternatives:** Cable Crunch, Decline Crunch, Reverse Crunch
- **Sources:** [Core muscle activation during Swiss ball and traditional abdominal exercises (Escamilla, 2010)](https://pubmed.ncbi.nlm.nih.gov/20436242/); [An electromyographic analysis of commercial and common abdominal exercises: implications for rehabilitation and training (Escamilla, 2006)](https://pubmed.ncbi.nlm.nih.gov/16494072/)

#### Tibialis Raise

- **Aliases:** Tib Raise, Wall Tibialis Raise
- **Mainly works:** Shins. **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** ankle dorsiflexion (new). **Level:** beginner. **Group in the app:** Calves. **Measured in:** reps
- **Already in the library:** no
- **Why:** No built-in trains the front of the shin.
- **How (draft):** Lean your back on a wall with your feet a step in front. Keep your legs straight and heels down. Pull your toes up towards your shins. Lower them slowly.
- **Common mistakes (draft):** Bending the knees; Only curling the toes; Dropping the feet. **Care (draft):** Use a non-slip floor. Move your feet closer to the wall to make it easier.
- **Alternatives:** Tib Bar Raise (proposed)
- **Sources:** [Hinge Health: How to Do Tibialis Raises](https://www.hingehealth.com/gb/en/resources/articles/tibialis-raises/)

#### Dumbbell Seated Calf Raise

- **Aliases:** DB Seated Calf Raise
- **Mainly works:** Soleus. **Also works:** Calves
- **Equipment:** Dumbbell. **Pattern:** Calf raise. **Level:** beginner. **Group in the app:** Calves. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing seated calf raise is a machine. This gives a soleus-leaning option without one. The cited trial used machines.
- **How (draft):** Sit on a bench with the balls of your feet on a low step. Rest the dumbbells on your thighs near your knees. Push up onto your toes. Lower your heels slowly below the step.
- **Common mistakes (draft):** Bouncing at the bottom; Helping with the hands; Using a short range. **Care (draft):** Put a towel under the dumbbells if they dig in. Keep the step from sliding.
- **Alternatives:** Seated Calf Raise, Standing Calf Raise, Dumbbell Standing Calf Raise
- **Sources:** [Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training (Kinoshita, 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835/)

#### Copenhagen Adduction

- **Aliases:** Copenhagen Adductor Exercise, Copenhagen Side Plank Raise
- **Mainly works:** Inner thighs. **Also works:** Obliques, Side glutes (abductors)
- **Equipment:** Bodyweight. **Pattern:** hip adduction (new). **Level:** advanced. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** The adductors have only one built-in, a machine. This is counted in reps, not held.
- **How (draft):** Lie on your side with your top leg on a bench and your forearm on the floor. Lift your hips so your body is straight. Bring your lower leg up to meet the bench. Lower slowly.
- **Common mistakes (draft):** Letting the hips sag; Starting with the ankle on the bench too early; Dropping the lower leg. **Care (draft):** Start with your knee, not your ankle, on the bench. Build up slowly, as it can make the inner thighs very sore.
- **Alternatives:** Cable Hip Adduction (proposed), Machine Hip Adduction, Side-Lying Hip Adduction (proposed)
- **Sources:** [EMG evaluation of hip adduction exercises for soccer players: implications for exercise selection in prevention and treatment of groin injuries (Serner, 2014)](https://pubmed.ncbi.nlm.nih.gov/23511698/); [The Neuromuscular Effects of the Copenhagen Adductor Exercise: A Systematic Review (Schaber, 2021)](https://pubmed.ncbi.nlm.nih.gov/34631242/)

#### Cable Hip Adduction

- **Aliases:** Standing Cable Adduction
- **Mainly works:** Inner thighs. **Also works:** nothing listed
- **Equipment:** Cable. **Pattern:** hip adduction (new). **Level:** beginner. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing adduction is a machine. The cited study tested an elastic-band version of the movement.
- **How (draft):** Fix an ankle strap to a low pulley and stand side-on, near leg strapped. Hold a support and step away a little. Pull the strapped leg in and slightly across the other. Return slowly.
- **Common mistakes (draft):** Leaning to swing the leg; Turning the hips; Letting the weight yank the leg out. **Care (draft):** Hold a support the whole time. Stop if you feel sharp pain.
- **Alternatives:** Machine Hip Adduction, Copenhagen Adduction (proposed), Side-Lying Hip Adduction (proposed)
- **Sources:** [EMG evaluation of hip adduction exercises for soccer players: implications for exercise selection in prevention and treatment of groin injuries (Serner, 2014)](https://pubmed.ncbi.nlm.nih.gov/23511698/)

#### Dumbbell Side Lunge

- **Aliases:** Dumbbell Lateral Lunge
- **Mainly works:** Quads, Glutes. **Also works:** Inner thighs, Side glutes (abductors)
- **Equipment:** Dumbbell. **Pattern:** Single-leg squat or lunge. **Level:** intermediate. **Group in the app:** Quads. **Measured in:** reps
- **Already in the library:** no
- **Why:** All existing lunges go forward or back. One study supports the adductor claim; ACE lists hips and thighs, without naming muscles.
- **How (draft):** Stand tall with a dumbbell in each hand or one at your chest. Take a wide step to one side. Sit back over that foot and keep the other leg straight. Push back to the start.
- **Common mistakes (draft):** Letting the knee fall inwards; Lifting the heel; Stepping too narrow. **Care (draft):** Try it without weight first. Only go as deep as is comfortable.
- **Alternatives:** Forward Lunge, Reverse Lunge, Split Squat, Step-Up
- **Sources:** [Adductor longus activation during common hip exercises (Delmore, 2014)](https://pubmed.ncbi.nlm.nih.gov/23945760/); [ACE Exercise Library: Side Lunge](https://www.acefitness.org/resources/everyone/exercise-library/50/side-lunge/)

#### Side-Lying Hip Abduction

- **Aliases:** Side-Lying Leg Raise
- **Mainly works:** Side glutes (abductors). **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** Hip abduction. **Level:** beginner. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** Existing abductions need a machine or cable. This one needs nothing.
- **How (draft):** Lie on your side with your legs straight and stacked. Keep your top hip facing forward. Lift your top leg, heel first. Lower slowly.
- **Common mistakes (draft):** Rolling the hip backwards; Pointing the toes up; Lifting too high. **Care (draft):** Bend the lower leg for balance. Stop if you feel sharp pain.
- **Alternatives:** Machine Hip Abduction, Cable Hip Abduction, Pelvic Drop (proposed)
- **Sources:** [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/); [An examination of the gluteal muscle activity associated with dynamic hip abduction and hip external rotation exercise: a systematic review (Macadam, 2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4595911/)

#### Pelvic Drop

- **Aliases:** Hip Hitch, Hip Hike
- **Mainly works:** Side glutes (abductors). **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** Hip abduction. **Level:** beginner. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** The standing leg does the work while the pelvis moves. A review found high activity in every part of both side glutes.
- **How (draft):** Stand sideways on a step with one foot hanging off. Keep your standing leg straight. Let the free hip drop a little. Lift it back up using the standing hip.
- **Common mistakes (draft):** Bending the standing knee; Leaning the body sideways; Pushing with the free foot. **Care (draft):** Hold a rail or wall. Stop if you feel sharp pain.
- **Alternatives:** Side-Lying Hip Abduction (proposed), Cable Hip Abduction, Machine Hip Abduction
- **Sources:** [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/)

#### Cable Woodchop

- **Aliases:** Cable Wood Chop, Cable Chop, High-to-Low Woodchop
- **Mainly works:** Obliques. **Also works:** Abs, Deep abs
- **Equipment:** Cable. **Pattern:** trunk rotation (new). **Level:** intermediate. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** The Pallof press resists rotation; this one makes it against a load. ACE lists the chop only as full body, so the oblique claim rests on loaded torso twists.
- **How (draft):** Set the pulley high and stand side-on to it. Hold the handle with both hands, arms nearly straight. Pull down and across your body as your chest and hips turn. Return slowly.
- **Common mistakes (draft):** Pulling with the arms only; Twisting the back while the hips stay locked; Using too much weight. **Care (draft):** Let your back foot turn with you. Stop if you feel sharp pain.
- **Alternatives:** Machine Torso Rotation (proposed), Pallof Press, Russian Twist
- **Sources:** [ACE Exercise Library: Kneeling Wood Chop](https://www.acefitness.org/resources/everyone/exercise-library/340/kneeling-wood-chop/); [Core Muscle Activity, Exercise Preference, and Perceived Exertion during Core Exercise with Elastic Resistance versus Machine (Vinstrup, 2015)](https://pubmed.ncbi.nlm.nih.gov/26557405/)

#### Kettlebell Clean

- **Aliases:** KB Clean, Single-Arm Kettlebell Clean
- **Mainly works:** Glutes, Hamstrings. **Also works:** Obliques, Lower back, Forearm flexors and grip, Quads
- **Equipment:** Kettlebell. **Pattern:** Ballistic hinge. **Level:** intermediate. **Group in the app:** Full body. **Measured in:** reps
- **Already in the library:** no
- **Why:** Ends at the shoulder, not in a swing. An EMG study concluded that the swing, clean and snatch place different demands on the body.
- **How (draft):** Start with the bell in front of you and hike it back between your legs. Drive your hips forward. Keep your elbow close as the bell comes up. Turn your hand around it and catch it at your chest.
- **Common mistakes (draft):** Letting the bell swing far out; Banging it on the forearm; Pulling with the arm. **Care (draft):** Learn the swing first. Keep the space around you clear.
- **Alternatives:** Kettlebell Swing, Kettlebell Snatch (proposed)
- **Sources:** [Electromyographical Comparison of Muscle Activation Patterns Across Three Commonly Performed Kettlebell Exercises (Lyons, 2017)](https://pubmed.ncbi.nlm.nih.gov/28394829/)

#### Kettlebell Shoulder Press

- **Aliases:** KB Shoulder Press, KB Press, Kettlebell Overhead Press
- **Mainly works:** Front delts. **Also works:** Side delts, Triceps, Serratus, Traps (upper)
- **Equipment:** Kettlebell. **Pattern:** Overhead press. **Level:** intermediate. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** Barbell, dumbbell and machine presses exist, but no kettlebell one.
- **How (draft):** Hold the bell at your shoulder with a straight wrist. Brace your middle and glutes. Press the bell up until your arm is straight. Lower it slowly to the shoulder.
- **Common mistakes (draft):** Leaning back; Letting the wrist bend back; Pressing out in front. **Care (draft):** Bring the bell to your shoulder with care. Stop if you feel sharp pain.
- **Alternatives:** Standing Dumbbell Shoulder Press, Seated Dumbbell Shoulder Press, Overhead Press
- **Sources:** [Electromyographic analysis of shoulder-complex muscles performing overhead presses with dumbbell, kettlebell, and bottom-up kettlebell (Busch, 2024)](https://pubmed.ncbi.nlm.nih.gov/38432822/); [ACE ProSource: Dynamite Delts: ACE Research Identifies Top Shoulder Exercises](https://www.acefitness.org/continuing-education/prosource/september-2014/4972/dynamite-delts-ace-research-identifies-top-shoulder-exercises/)

#### Kettlebell Deadlift

- **Aliases:** KB Deadlift
- **Mainly works:** Glutes, Hamstrings, Lower back. **Also works:** Quads, Forearm flexors and grip
- **Equipment:** Kettlebell. **Pattern:** Hip hinge. **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** A natural first step before a swing, and the library has no kettlebell hinge from the floor. The sources cover barbell deadlifts.
- **How (draft):** Stand with the bell between your feet. Push your hips back and hold the handle with both hands. Push the floor away and stand up. Lower it by pushing your hips back again.
- **Common mistakes (draft):** Squatting straight down; Rounding the back; Leaning back at the top. **Care (draft):** Keep the bell close to you. Start light to learn the hinge.
- **Alternatives:** Deadlift, Trap-Bar Deadlift, Dumbbell Romanian Deadlift
- **Sources:** [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/); [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/)

### P2

#### Cable Internal Rotation

- **Aliases:** Standing Cable Internal Rotation
- **Mainly works:** Rotator cuff. **Also works:** Chest, Lats
- **Equipment:** Cable. **Pattern:** None. **Level:** beginner. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** The opposite rotation to external rotation, so it balances that exercise and has no true stand-in. The study covers standing internal rotation; its summary gives no figure for this arm position.
- **How (draft):** Set the pulley at elbow height and stand side-on to it. Hold the handle with the near hand, elbow bent and tucked to your side. Turn your forearm inwards across your belly. Return slowly.
- **Common mistakes (draft):** Pulling with the chest and shoulder instead of turning the arm; Letting the elbow swing forward. **Care (draft):** Keep the load light and the end range comfortable. Stop if you feel sharp pain.
- **Alternatives:** Cable External Rotation (proposed)
- **Sources:** [Electromyographic analysis of shoulder girdle muscles during common internal rotation exercises (Alizadehkhaiyat, 2015)](https://pubmed.ncbi.nlm.nih.gov/26491615/)

#### Lying Dumbbell Serratus Punch

- **Aliases:** Serratus Punch, Supine Serratus Punch
- **Mainly works:** Serratus. **Also works:** nothing listed
- **Equipment:** Dumbbell. **Pattern:** scapular protraction (new). **Level:** beginner. **Group in the app:** Chest. **Measured in:** reps
- **Already in the library:** no
- **Why:** The elbows stay straight and only the shoulder blades move, so it isn't a press.
- **How (draft):** Lie on your back holding dumbbells above your chest, arms straight. Push the weights a few centimetres closer to the ceiling without bending your elbows. Let your shoulder blades sink back to the bench or floor. Repeat slowly.
- **Common mistakes (draft):** Bending the elbows, which makes it a press; Moving too fast for such a short range. **Care (draft):** Keep a firm grip with your thumbs around the handles. Choose a load you can hold steady above you.
- **Alternatives:** Push-Up Plus (proposed)
- **Sources:** [Serratus anterior or pectoralis minor: Which muscle has the upper hand during protraction exercises? (Castelein, 2016)](https://pubmed.ncbi.nlm.nih.gov/26749459/); [Serratus anterior muscle activity during selected rehabilitation exercises (Decker, 1999)](https://pubmed.ncbi.nlm.nih.gov/10569366/)

#### Decline Dumbbell Fly

- **Aliases:** Decline Dumbbell Chest Fly
- **Mainly works:** Chest (lower). **Also works:** Front delts
- **Equipment:** Dumbbell. **Pattern:** Chest fly. **Level:** intermediate. **Group in the app:** Chest. **Measured in:** reps
- **Already in the library:** no
- **Why:** Flat and incline dumbbell flies are separate built-ins, and this completes the set. The lower lean is inferred from decline presses, not from a fly study.
- **How (draft):** Lie on a slightly declined bench with your feet secured. Hold the dumbbells above your chest, elbows slightly bent. Open your arms wide until you feel a light stretch. Bring them back together in the same arc.
- **Common mistakes (draft):** Going too deep at the bottom; Straightening and bending the elbows like a press; Using too much decline. **Care (draft):** Have someone hand you the dumbbells if they are heavy. Sit up slowly afterwards.
- **Alternatives:** Cable Fly, Pec Deck Fly, Dumbbell Chest Fly
- **Sources:** [Electromyographic activity of the pectoralis major in bench press variants: systematic review (Applied Sciences, 2023)](https://www.mdpi.com/2076-3417/13/8/5203)

#### Decline Machine Chest Press

- **Aliases:** Machine Decline Press
- **Mainly works:** Chest (lower). **Also works:** Front delts, Triceps
- **Equipment:** Machine. **Pattern:** Horizontal press. **Level:** beginner. **Group in the app:** Chest. **Measured in:** reps
- **Already in the library:** no
- **Why:** Flat and incline machines exist, but no decline one. The source covers decline bench presses, not machines.
- **How (draft):** Set the seat so the handles line up with your lower chest. Keep your back against the pad. Press the handles away and slightly down. Return slowly until you feel a light stretch.
- **Common mistakes (draft):** Setting the seat too low; Locking the elbows hard; Letting the weight stack slam. **Care (draft):** Check the seat and pins before you start. Stop if you feel sharp pain.
- **Alternatives:** Decline Barbell Bench Press, Decline Dumbbell Press, Machine Chest Press
- **Sources:** [Electromyographic activity of the pectoralis major in bench press variants: systematic review (Applied Sciences, 2023)](https://www.mdpi.com/2076-3417/13/8/5203)

#### Machine Lateral Raise

- **Aliases:** Lateral Raise Machine
- **Mainly works:** Side delts. **Also works:** Traps (upper), Front delts
- **Equipment:** Machine. **Pattern:** Lateral raise. **Level:** beginner. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** Dumbbell and cable versions exist; a machine is a third kind of equipment. The cited trial tested dumbbells and cables.
- **How (draft):** Sit with your arms against the pads, elbows bent. Raise your arms out to the sides, leading with the elbows. Stop at about shoulder height. Lower slowly without resting the stack.
- **Common mistakes (draft):** Shrugging the weight up; Pushing with the hands; Dropping the weight. **Care (draft):** Line your shoulders up with the machine's pivot. Stop if you feel sharp pain.
- **Alternatives:** Dumbbell Lateral Raise, Cable Lateral Raise
- **Sources:** [Dumbbell versus cable lateral raises for lateral deltoid hypertrophy: an experimental study (Larsen, 2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12277279/)

#### Zottman Curl

- **Aliases:** Dumbbell Zottman Curl
- **Mainly works:** Biceps. **Also works:** Brachioradialis, Brachialis, Forearm extensors
- **Equipment:** Dumbbell. **Pattern:** Elbow flexion (curl). **Level:** intermediate. **Group in the app:** Biceps. **Measured in:** reps
- **Already in the library:** no
- **Why:** The grip turns within each rep: palms up to lift, palms down to lower. That is a different movement, not a fixed grip variant. The sources cover its two halves, not the whole.
- **How (draft):** Hold dumbbells at your sides with your palms forward. Curl them up. At the top, turn your palms to face down. Lower slowly with palms down, then turn them back.
- **Common mistakes (draft):** Turning the hands too early; Dropping the weight on the way down; Swinging the elbows. **Care (draft):** Use less weight than for a normal curl. Stop if you feel sharp pain.
- **Alternatives:** Dumbbell Curl, Hammer Curl, Reverse Curl
- **Sources:** [Biceps Brachii and Brachioradialis Excitation in Biceps Curl Exercise: Different Handgrips, Different Synergy (Coratella, 2023)](https://pubmed.ncbi.nlm.nih.gov/36976950/); [Differences in electromyographic activity of biceps brachii and brachioradialis while performing three variants of curl (Marcolin, 2018)](https://pmc.ncbi.nlm.nih.gov/articles/PMC6047503/)

#### Cable Reverse Curl

- **Aliases:** Reverse Grip Cable Curl
- **Mainly works:** Brachioradialis, Brachialis. **Also works:** Biceps, Forearm extensors
- **Equipment:** Cable. **Pattern:** Elbow flexion (curl). **Level:** beginner. **Group in the app:** Forearms. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing Reverse Curl uses a barbell. A palms-down grip lowers biceps activity, but studies disagree on whether it raises the brachioradialis.
- **How (draft):** Attach a straight bar to a low pulley and hold it palms down. Keep your elbows at your sides. Curl the bar up without bending your wrists. Lower slowly.
- **Common mistakes (draft):** Letting the wrists bend back; Moving the elbows forward; Leaning back. **Care (draft):** Use an EZ attachment if a straight bar bothers your wrists. Stop if you feel sharp pain.
- **Alternatives:** Reverse Curl, Cable Rope Hammer Curl, Hammer Curl
- **Sources:** [Biceps Brachii and Brachioradialis Excitation in Biceps Curl Exercise: Different Handgrips, Different Synergy (Coratella, 2023)](https://pubmed.ncbi.nlm.nih.gov/36976950/); [Differences in electromyographic activity of biceps brachii and brachioradialis while performing three variants of curl (Marcolin, 2018)](https://pmc.ncbi.nlm.nih.gov/articles/PMC6047503/)

#### Wrist Roller

- **Aliases:** Forearm Roller
- **Mainly works:** Forearm flexors and grip, Forearm extensors. **Also works:** Brachioradialis
- **Equipment:** Other, needs a wrist roller. **Pattern:** None. **Level:** intermediate. **Group in the app:** Forearms. **Measured in:** reps
- **Already in the library:** no
- **Why:** The only candidate that trains both sides of the forearm in one lift. The source is weak: an encyclopedia article, as no study was found.
- **How (draft):** Hold the roller in front of you with the weight hanging down. Turn it with one hand after the other to wind the cord up. Wind it down again slowly. Count one full trip up and down as one rep.
- **Common mistakes (draft):** Letting the weight drop; Raising the shoulders; Counting each hand turn as a rep. **Care (draft):** Keep your feet clear of the hanging weight. Rest your forearms on a rack if your shoulders tire first.
- **Alternatives:** Wrist Curl, Reverse Wrist Curl
- **Sources:** [Wikipedia: Wrist roller](https://en.wikipedia.org/wiki/Wrist_roller)

#### Dumbbell Wrist Curl

- **Aliases:** DB Wrist Curl
- **Mainly works:** Forearm flexors and grip. **Also works:** nothing listed
- **Equipment:** Dumbbell. **Pattern:** wrist flexion (new). **Level:** beginner. **Group in the app:** Forearms. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing Wrist Curl uses a barbell. With this one, the pattern has two members.
- **How (draft):** Sit and rest your forearms on your thighs, palms up. Let your wrists bend back over your knees. Curl the dumbbells up with your wrists only. Lower slowly.
- **Common mistakes (draft):** Lifting the forearms off the thighs; Bending the elbows; Using fast, short reps. **Care (draft):** Start light, because the wrist is a small joint. Stop if you feel sharp pain.
- **Alternatives:** Wrist Curl
- **Sources:** [Effect of 12 weeks of wrist and forearm training on high school baseball players (Szymanski, 2004)](https://pubmed.ncbi.nlm.nih.gov/15320673/)

#### Dumbbell Reverse Wrist Curl

- **Aliases:** DB Reverse Wrist Curl
- **Mainly works:** Forearm extensors. **Also works:** nothing listed
- **Equipment:** Dumbbell. **Pattern:** wrist extension (new). **Level:** beginner. **Group in the app:** Forearms. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing Reverse Wrist Curl uses a barbell. With this one, the pattern has two members.
- **How (draft):** Sit and rest your forearms on your thighs, palms down. Let your hands hang over your knees. Lift the backs of your hands towards you. Lower slowly.
- **Common mistakes (draft):** Going as heavy as a palms-up wrist curl; Lifting the forearms. **Care (draft):** Use a light load. Stop if you feel sharp pain.
- **Alternatives:** Reverse Wrist Curl
- **Sources:** [Effect of 12 weeks of wrist and forearm training on high school baseball players (Szymanski, 2004)](https://pubmed.ncbi.nlm.nih.gov/15320673/)

#### Machine Back Extension

- **Aliases:** Seated Back Extension Machine
- **Mainly works:** Lower back. **Also works:** Glutes, Hamstrings
- **Equipment:** Machine. **Pattern:** back extension (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** A seated stack machine. It worked the glutes and hamstrings less than the bench version in the cited study.
- **How (draft):** Sit with the pad across your upper back. Fix your feet and brace your middle. Push back until you are just past upright. Return slowly.
- **Common mistakes (draft):** Throwing your weight back; Using too large a range; Letting the stack slam. **Care (draft):** Set the range stop if the machine has one. Stop if you feel sharp pain.
- **Alternatives:** Back Extension (proposed), Prone Back Extension (proposed)
- **Sources:** [Comparison of Muscle Activity in Three Single-Joint, Hip Extension Exercises in Resistance-Trained Women (Andersen, 2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8057707/)

#### Prone Back Extension

- **Aliases:** Superman, Floor Back Extension
- **Mainly works:** Lower back. **Also works:** Glutes, Hamstrings
- **Equipment:** Bodyweight. **Pattern:** back extension (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** A floor exercise that needs no bench. The bench version bends at the hip with the feet fixed.
- **How (draft):** Lie face down with your arms by your sides or ahead of you. Lift your chest, and your legs if you like, a little off the floor. Pause for a moment. Lower slowly.
- **Common mistakes (draft):** Lifting as high as possible; Throwing the head back; Rushing. **Care (draft):** Keep the lift small and comfortable. Stop if you feel sharp pain.
- **Alternatives:** Back Extension (proposed), Machine Back Extension (proposed), Bird Dog
- **Sources:** [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/); [Neuromuscular Evaluation of Trunk-Training Exercises (Konrad, 2001)](https://pmc.ncbi.nlm.nih.gov/articles/PMC155519/)

#### Captain's Chair Knee Raise

- **Aliases:** Vertical Knee Raise, Roman Chair Knee Raise
- **Mainly works:** Abs, Obliques. **Also works:** Hip flexors
- **Equipment:** Bodyweight, needs a captain's chair. **Pattern:** Trunk flexion. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** Different equipment from hanging: the forearms carry the body, so grip isn't the limit.
- **How (draft):** Rest your forearms on the pads with your back against the rest. Let your legs hang. Lift your knees towards your chest. Lower slowly.
- **Common mistakes (draft):** Swinging the legs; Arching off the back pad; Shrugging into the shoulders. **Care (draft):** Step on and off with care. Stop if you feel sharp pain.
- **Alternatives:** Hanging Knee Raise (proposed), Hanging Leg Raise, Bicycle Crunch
- **Sources:** [American Council on Exercise (ACE)-sponsored Study Reveals Best and Worst Abdominal Exercises](https://www.acefitness.org/about-ace/press-room/press-releases/246/american-council-on-exercise-ace-sponsored-study)

#### Bodyweight Standing Calf Raise

- **Aliases:** Bodyweight Calf Raise, Heel Raise
- **Mainly works:** Calves, Soleus. **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** Calf raise. **Level:** beginner. **Group in the app:** Calves. **Measured in:** reps
- **Already in the library:** no
- **Why:** All existing calf raises are machine or dumbbell records. This needs no equipment. The cited trial used machines.
- **How (draft):** Stand with the balls of your feet on a step and hold a support. Let your heels drop a little. Push up onto your toes. Lower slowly.
- **Common mistakes (draft):** Bouncing; Bending the knees to help; Rolling onto the outer toes. **Care (draft):** Hold a wall or rail for balance. Stop if you feel sharp pain.
- **Alternatives:** Dumbbell Standing Calf Raise, Single-Leg Standing Calf Raise, Standing Calf Raise
- **Sources:** [Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training (Kinoshita, 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835/)

#### Side-Lying Hip Adduction

- **Aliases:** Side-Lying Inner Thigh Raise
- **Mainly works:** Inner thighs. **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** hip adduction (new). **Level:** beginner. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** A beginner floor option. It had the highest adductor longus activity of six exercises in the cited study.
- **How (draft):** Lie on your side with your top leg bent and that foot in front of you. Keep your lower leg straight. Lift the lower leg off the floor. Lower slowly.
- **Common mistakes (draft):** Rolling backwards; Bending the lower knee; Swinging the leg. **Care (draft):** Rest your head on your arm. Stop if you feel sharp pain.
- **Alternatives:** Machine Hip Adduction, Cable Hip Adduction (proposed), Copenhagen Adduction (proposed)
- **Sources:** [Adductor longus activation during common hip exercises (Delmore, 2014)](https://pubmed.ncbi.nlm.nih.gov/23945760/)

#### Lateral Step-Up

- **Aliases:** Side Step-Up, Dumbbell Lateral Step-Up
- **Mainly works:** Quads, Glutes. **Also works:** Side glutes (abductors), Hamstrings
- **Equipment:** Dumbbell. **Pattern:** Single-leg squat or lunge. **Level:** intermediate. **Group in the app:** Quads. **Measured in:** reps
- **Already in the library:** no
- **Why:** The step is sideways and the working leg starts beside the body, unlike the forward Step-Up. Studies measure the two separately.
- **How (draft):** Stand beside a low box with one foot on it. Push through that foot and stand up. Touch the other foot lightly on top. Lower slowly to the same side.
- **Common mistakes (draft):** Pushing off the floor leg; Letting the knee fall inwards; Using too high a box. **Care (draft):** Check that the box doesn't slide. Start with a low box and no weight.
- **Alternatives:** Step-Up, Split Squat, Dumbbell Side Lunge (proposed)
- **Sources:** [Electromyographic activity in the gluteus medius, gluteus maximus, biceps femoris, vastus lateralis, vastus medialis and rectus femoris during the Monopodal Squat, Forward Lunge and Lateral Step-Up exercises (Muyor, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7112217/); [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/); [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/)

#### Machine Torso Rotation

- **Aliases:** Torso Rotation Machine, Rotary Torso
- **Mainly works:** Obliques. **Also works:** Lower back
- **Equipment:** Machine. **Pattern:** trunk rotation (new). **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** No rotation machine exists in the library.
- **How (draft):** Sit tall and set the start position to one side. Hold the pads or handles. Turn smoothly to the other side. Return slowly, then switch sides after the set.
- **Common mistakes (draft):** Starting from too far round; Jerking into the turn; Moving the hips off the seat. **Care (draft):** Choose a start position with no strain. Stop if you feel sharp pain.
- **Alternatives:** Cable Woodchop (proposed), Russian Twist, Pallof Press
- **Sources:** [Core Muscle Activity, Exercise Preference, and Perceived Exertion during Core Exercise with Elastic Resistance versus Machine (Vinstrup, 2015)](https://pubmed.ncbi.nlm.nih.gov/26557405/)

#### Dumbbell Side Bend

- **Aliases:** DB Side Bend, Standing Side Bend
- **Mainly works:** Obliques. **Also works:** Lower back, Forearm flexors and grip
- **Equipment:** Dumbbell. **Pattern:** None. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** No built-in bends sideways. The source tested lateral flexion without a dumbbell.
- **How (draft):** Stand tall with one dumbbell at your side. Bend sideways towards it a little way. Use the other side of your waist to stand up straight. Finish the set, then swap hands.
- **Common mistakes (draft):** Holding a dumbbell in both hands, which cancels the load; Leaning forward; Using a big, fast range. **Care (draft):** Keep the movement slow and small. Stop if you feel sharp pain.
- **Alternatives:** Suitcase Carry (proposed), Pallof Press, Cable Woodchop (proposed)
- **Sources:** [Neuromuscular Evaluation of Trunk-Training Exercises (Konrad, 2001)](https://pmc.ncbi.nlm.nih.gov/articles/PMC155519/)

#### Stability Ball Rollout

- **Aliases:** Swiss Ball Rollout
- **Mainly works:** Abs, Obliques. **Also works:** Lats, Deep abs
- **Equipment:** Other, needs a stability ball. **Pattern:** Anti-extension (plank). **Level:** intermediate. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** Different equipment from the ab wheel, and easier to start with.
- **How (draft):** Kneel with your forearms on the ball. Brace your middle. Roll the ball forward as far as you can without your hips sagging. Pull it back.
- **Common mistakes (draft):** Letting the lower back sag; Moving only the hips; Rolling out too far. **Care (draft):** Use a ball that is firm and undamaged. Start with a short roll.
- **Alternatives:** Ab Wheel Rollout, Dead Bug, Plank
- **Sources:** [Core muscle activation during Swiss ball and traditional abdominal exercises (Escamilla, 2010)](https://pubmed.ncbi.nlm.nih.gov/20436242/)

#### Turkish Get-Up

- **Aliases:** Kettlebell Turkish Get-Up, TGU
- **Mainly works:** Front delts, Glutes. **Also works:** Rotator cuff, Triceps, Obliques, Quads
- **Equipment:** Kettlebell. **Pattern:** None. **Level:** advanced. **Group in the app:** Full body. **Measured in:** reps
- **Already in the library:** no
- **Why:** No built-in goes from lying to standing under load. The study measured shoulder muscles only; the glutes, quads and obliques are inferred from the movement.
- **How (draft):** Lie on your back and press the bell up with one arm. Roll onto your other elbow, then your hand. Sweep your leg back into a kneel, then stand up. Reverse each step to lie down.
- **Common mistakes (draft):** Bending the arm that holds the bell; Skipping steps; Rushing. **Care (draft):** Practise with no weight first. Keep your eyes on the bell until you kneel.
- **Alternatives:** Kettlebell Shoulder Press (proposed), Standing Dumbbell Shoulder Press
- **Sources:** [A descriptive analysis of shoulder muscle activities during individual stages of the Turkish Get-Up exercise (St-Onge, 2019)](https://pubmed.ncbi.nlm.nih.gov/30691756/)

#### Kettlebell Row

- **Aliases:** KB Row, Single-Arm Kettlebell Row
- **Mainly works:** Lats, Traps (middle). **Also works:** Rhomboids, Rear delts, Biceps, Brachialis
- **Equipment:** Kettlebell. **Pattern:** Row. **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** The same movement as the dumbbell row with other equipment, which the library keeps separate. The sources cover rows in general.
- **How (draft):** Put one hand on a bench and hinge forward. Let the bell hang from the other hand. Pull it towards your hip. Lower slowly.
- **Common mistakes (draft):** Twisting the body to lift; Shrugging; Rounding the back. **Care (draft):** Keep your back flat and supported. Stop if you feel sharp pain.
- **Alternatives:** One-Arm Dumbbell Row, Chest-Supported Dumbbell Row (proposed), Single-Arm Cable Row
- **Sources:** [Comparison of different rowing exercises: trunk muscle activation and lumbar spine motion, load, and stiffness (Fenwick, 2009)](https://pubmed.ncbi.nlm.nih.gov/19197209/); [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/)

#### Belt Squat

- **Aliases:** Hip Belt Squat, Belt Squat Machine
- **Mainly works:** Quads. **Also works:** Glutes, Hamstrings
- **Equipment:** Machine, needs a belt squat machine. **Pattern:** Squat. **Level:** beginner. **Group in the app:** Quads. **Measured in:** reps
- **Already in the library:** no
- **Why:** The load hangs from the hips, so the trunk and glutes worked less than in a back squat in the cited study.
- **How (draft):** Fasten the belt round your hips and clip it to the machine. Stand with your feet about shoulder width apart. Release the safety and squat down. Stand up without locking your knees hard.
- **Common mistakes (draft):** Letting the knees fall in; Pulling on the handles; Cutting the depth short. **Care (draft):** Set the safety catch before you unclip. Check the belt clip each set.
- **Alternatives:** Hack Squat, Leg Press, Smith Machine Squat
- **Sources:** [Activity of Trunk and Lower Extremity Musculature: Comparison Between Parallel Back Squats and Belt Squats (Joseph, 2020)](https://pubmed.ncbi.nlm.nih.gov/32269663/); [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/)

#### Barbell Lunge

- **Aliases:** BB Lunge, Barbell Forward Lunge
- **Mainly works:** Quads, Glutes. **Also works:** Side glutes (abductors), Hamstrings, Inner thighs
- **Equipment:** Barbell. **Pattern:** Single-leg squat or lunge. **Level:** intermediate. **Group in the app:** Quads. **Measured in:** reps
- **Already in the library:** no
- **Why:** Every existing lunge is a dumbbell record.
- **How (draft):** Rest the bar on your upper back. Step forward. Lower until both knees are bent. Push back to the start.
- **Common mistakes (draft):** Leaning far forward; Taking a short step; Letting the front knee fall in. **Care (draft):** Use a rack to load and unload the bar. Learn it with no weight first.
- **Alternatives:** Forward Lunge, Reverse Lunge, Bulgarian Split Squat
- **Sources:** [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/); [Electromyographic activity in the gluteus medius, gluteus maximus, biceps femoris, vastus lateralis, vastus medialis and rectus femoris during the Monopodal Squat, Forward Lunge and Lateral Step-Up exercises (Muyor, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7112217/)

#### Bodyweight Reverse Lunge

- **Aliases:** Bodyweight Lunge
- **Mainly works:** Quads, Glutes. **Also works:** Side glutes (abductors), Hamstrings, Inner thighs
- **Equipment:** Bodyweight. **Pattern:** Single-leg squat or lunge. **Level:** beginner. **Group in the app:** Quads. **Measured in:** reps
- **Already in the library:** no
- **Why:** No single-leg squat or lunge is available without dumbbells. The sources cover lunges in general.
- **How (draft):** Stand tall with your hands on your hips. Step back with one foot. Lower until both knees are bent. Push through the front foot to stand.
- **Common mistakes (draft):** Stepping back too narrow; Pushing off the back foot; Leaning to one side. **Care (draft):** Hold a wall if you lose balance. Only go as deep as is comfortable.
- **Alternatives:** Reverse Lunge, Split Squat, Bodyweight Squat
- **Sources:** [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/); [Electromyographic activity in the gluteus medius, gluteus maximus, biceps femoris, vastus lateralis, vastus medialis and rectus femoris during the Monopodal Squat, Forward Lunge and Lateral Step-Up exercises (Muyor, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7112217/)

#### Single-Leg Glute Bridge

- **Aliases:** One-Leg Glute Bridge
- **Mainly works:** Glutes. **Also works:** Side glutes (abductors), Hamstrings
- **Equipment:** Bodyweight. **Pattern:** Hip extension. **Level:** beginner. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** One side instead of both, and on the floor, unlike the single-leg hip thrust on a bench.
- **How (draft):** Lie on your back with one foot flat and the other leg lifted. Push through the flat foot to lift your hips. Pause when your body is in line. Lower slowly.
- **Common mistakes (draft):** Letting one hip drop; Arching the lower back; Pushing from the toes. **Care (draft):** Do the two-leg bridge first. Stop if you feel sharp pain.
- **Alternatives:** Glute Bridge, Single-Leg Hip Thrust, Hip Thrust
- **Sources:** [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/)

#### Glute-Ham Raise

- **Aliases:** GHR
- **Mainly works:** Hamstrings. **Also works:** Glutes, Calves, Lower back
- **Equipment:** Bodyweight, needs a glute-ham bench. **Pattern:** Knee flexion. **Level:** advanced. **Group in the app:** Hamstrings. **Measured in:** reps
- **Already in the library:** no
- **Why:** Has its own bench. The footplate and pad give a different range from the Nordic curl on the floor.
- **How (draft):** Set your knees on or just behind the pad and lock your feet in. Start upright with a straight body. Lower yourself forward slowly. Pull back up with your hamstrings.
- **Common mistakes (draft):** Bending at the hips; Dropping fast; Pushing off with the hands every rep. **Care (draft):** Use your hands to help while you learn it. Start with few reps, as it can make you very sore.
- **Alternatives:** Nordic Hamstring Curl, Lying Leg Curl, Seated Leg Curl
- **Sources:** [Muscle activation during various hamstring exercises (McAllister, 2014)](https://pubmed.ncbi.nlm.nih.gov/24149748/)

### P3

#### Barbell Upright Row

- **Aliases:** BB Upright Row
- **Mainly works:** Side delts, Traps (upper). **Also works:** Front delts, Rear delts, Biceps
- **Equipment:** Barbell. **Pattern:** None. **Level:** intermediate. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** A vertical pull along the body that no built-in has. Evidence is mixed: one ACE study found it weak for the delts.
- **How (draft):** Stand with the bar at your thighs, hands at least shoulder width apart. Pull the bar up close to your body, elbows leading. Stop when your elbows reach shoulder height or lower. Lower slowly.
- **Common mistakes (draft):** Using a very narrow grip; Pulling the elbows far above the shoulders; Leaning back to lift. **Care (draft):** Use a shorter range, or another exercise, if your shoulders feel pinched. Start light.
- **Alternatives:** Dumbbell Lateral Raise, Cable Lateral Raise, Barbell Shrug (proposed)
- **Sources:** [Effect of grip width on electromyographic activity during the upright row (McAllister, 2013)](https://pubmed.ncbi.nlm.nih.gov/22362088/); [ACE ProSource: Dynamite Delts: ACE Research Identifies Top Shoulder Exercises](https://www.acefitness.org/continuing-education/prosource/september-2014/4972/dynamite-delts-ace-research-identifies-top-shoulder-exercises/)

#### Reverse Hyperextension

- **Aliases:** Reverse Hyper
- **Mainly works:** Glutes, Hamstrings. **Also works:** Lower back
- **Equipment:** Machine, needs a reverse hyperextension machine. **Pattern:** back extension (new). **Level:** intermediate. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** The trunk stays still and the legs move, the reverse of a back extension. Two studies disagree on which of the two works the glutes more.
- **How (draft):** Lie face down on the pad with your hips at its edge. Hold the handles. Lift your legs behind you until they are in line with your body. Lower them slowly.
- **Common mistakes (draft):** Swinging the legs; Over-arching the lower back at the top. **Care (draft):** Control the swing on the way down. Start with no added load.
- **Alternatives:** Back Extension (proposed), Cable Pull-Through, Hip Thrust
- **Sources:** [Electromyographical Differences Between the Hyperextension and Reverse-Hyperextension (Cuthbert, 2021)](https://pubmed.ncbi.nlm.nih.gov/34027916/); [Biomechanical Comparison of the Reverse Hyperextension Machine and the Hyperextension Exercise (Lawrence, 2019)](https://pubmed.ncbi.nlm.nih.gov/30946266/)

#### Sit-Up

- **Aliases:** Bent-Knee Sit-Up
- **Mainly works:** Abs, Hip flexors. **Also works:** Obliques
- **Equipment:** Bodyweight. **Pattern:** Trunk flexion. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** The hips bend all the way up, which a crunch doesn't do, and the hip flexors work harder.
- **How (draft):** Lie on your back with your knees bent and feet flat. Curl up and keep going until you are sitting. Keep your arms across your chest. Roll back down slowly.
- **Common mistakes (draft):** Throwing the arms forward; Pulling on the neck; Dropping back down. **Care (draft):** Choose a crunch instead if your lower back is uncomfortable. Stop if you feel sharp pain.
- **Alternatives:** Crunch (proposed), Decline Crunch, Lying Leg Raise
- **Sources:** [Core muscle activation during Swiss ball and traditional abdominal exercises (Escamilla, 2010)](https://pubmed.ncbi.nlm.nih.gov/20436242/); [An electromyographic analysis of commercial and common abdominal exercises: implications for rehabilitation and training (Escamilla, 2006)](https://pubmed.ncbi.nlm.nih.gov/16494072/)

#### Tib Bar Raise

- **Aliases:** Tibialis Bar Raise
- **Mainly works:** Shins. **Also works:** nothing listed
- **Equipment:** Other, needs a tib bar. **Pattern:** ankle dorsiflexion (new). **Level:** beginner. **Group in the app:** Calves. **Measured in:** reps
- **Already in the library:** no
- **Why:** The loaded version, with its own equipment, so progress can be logged in kg. Few gyms have one, and the source is a coaching article.
- **How (draft):** Sit on a bench and slide your feet into the bar. Let your toes point down. Pull your toes up towards your shins. Lower slowly.
- **Common mistakes (draft):** Swinging the bar; Cutting the bottom of the range short. **Care (draft):** Lock the plate with a collar. Start with a very small plate.
- **Alternatives:** Tibialis Raise (proposed)
- **Sources:** [StrengthLog: How to Train Your Tibialis Anterior: Exercises and Workout](https://www.strengthlog.com/tibialis-anterior-exercises-workout/)

#### Side Plank Hip Abduction

- **Aliases:** Side Plank Leg Raise, Side Plank with Leg Lift
- **Mainly works:** Side glutes (abductors), Obliques. **Also works:** Glutes
- **Equipment:** Bodyweight. **Pattern:** Hip abduction. **Level:** advanced. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** The leg lifts are counted as reps, unlike a held side plank. It had the highest side glute activity of 18 exercises in one study.
- **How (draft):** Set up in a side plank on your forearm. Keep your body in one line. Lift your top leg. Lower it slowly without dropping your hips.
- **Common mistakes (draft):** Letting the hips sag; Rolling forwards; Bending the top leg. **Care (draft):** Master a plain side plank first. Stop if your shoulder hurts.
- **Alternatives:** Side-Lying Hip Abduction (proposed), Side Plank (proposed), Pelvic Drop (proposed)
- **Sources:** [Electromyographic analysis of gluteus medius and gluteus maximus during rehabilitation exercises (Boren, 2011)](https://pubmed.ncbi.nlm.nih.gov/22034614/); [An examination of the gluteal muscle activity associated with dynamic hip abduction and hip external rotation exercise: a systematic review (Macadam, 2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4595911/)

#### Stir the Pot

- **Aliases:** Stability Ball Stir the Pot
- **Mainly works:** Obliques, Abs. **Also works:** Deep abs
- **Equipment:** Other, needs a stability ball. **Pattern:** Anti-extension (plank). **Level:** advanced. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** Counted in circles, not seconds. The load keeps changing direction, unlike in a rollout.
- **How (draft):** Take a plank position with your forearms on a ball. Keep your hips still. Draw small circles with your forearms. Do the same number each way.
- **Common mistakes (draft):** Moving the hips in circles; Letting the back sag; Making the circles too large. **Care (draft):** Hold a steady plank on the ball first. Keep the ball on a non-slip floor.
- **Alternatives:** Stability Ball Rollout (proposed), Ab Wheel Rollout, Plank
- **Sources:** [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/)

#### Kettlebell Snatch

- **Aliases:** KB Snatch, Single-Arm Kettlebell Snatch
- **Mainly works:** Glutes, Hamstrings. **Also works:** Obliques, Lower back, Front delts, Forearm flexors and grip
- **Equipment:** Kettlebell. **Pattern:** Ballistic hinge. **Level:** advanced. **Group in the app:** Full body. **Measured in:** reps
- **Already in the library:** no
- **Why:** One movement from the hinge to overhead, unlike the clean or swing.
- **How (draft):** Hike the bell back between your legs with one hand. Drive your hips forward hard. Guide the bell up close to your body. Punch your hand through and lock it out overhead.
- **Common mistakes (draft):** Letting the bell flop onto the wrist; Pressing it up at the end; Rounding the back. **Care (draft):** Learn the swing and clean first. Keep the space around you clear.
- **Alternatives:** Kettlebell Swing, Kettlebell Clean (proposed)
- **Sources:** [Electromyographical Comparison of Muscle Activation Patterns Across Three Commonly Performed Kettlebell Exercises (Lyons, 2017)](https://pubmed.ncbi.nlm.nih.gov/28394829/)

### Need a decision

#### Dumbbell Scaption Raise

- **Aliases:** Full Can Raise, Scaption
- **Mainly works:** Side delts, Rotator cuff. **Also works:** Front delts, Serratus, Traps (upper)
- **Equipment:** Dumbbell. **Pattern:** Lateral raise. **Level:** beginner. **Group in the app:** Shoulders. **Measured in:** reps
- **Already in the library:** no
- **Why:** Blocked by the variant rule: it could be read as an angle variant of the lateral raise. It trains the supraspinatus, so the owner should choose between a record and an alias.
- **How (draft):** Stand with light dumbbells at your sides, thumbs up. Raise your arms halfway between the front and the side. Stop at about shoulder height. Lower slowly.
- **Common mistakes (draft):** Turning the thumbs down; Swinging the body; Shrugging at the start. **Care (draft):** Keep your thumbs up and the load light. Stop if you feel sharp pain.
- **Alternatives:** Dumbbell Lateral Raise, Cable Lateral Raise, Dumbbell Front Raise
- **Sources:** [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/); [Serratus anterior muscle activity during selected rehabilitation exercises (Decker, 1999)](https://pubmed.ncbi.nlm.nih.gov/10569366/)

#### Dead Hang

- **Aliases:** Bar Hang, Passive Hang
- **Mainly works:** Forearm flexors and grip. **Also works:** Lats
- **Equipment:** Bodyweight. **Pattern:** None. **Level:** beginner. **Group in the app:** Forearms. **Measured in:** time
- **Already in the library:** no
- **Why:** Not a duplicate: the library has no grip exercise. Blocked because it is measured in seconds. The evidence is from climbers hanging from finger holds.
- **How (draft):** Hold a pull-up bar with both hands, thumbs around it. Step off and hang with straight arms. Keep breathing and hold for the planned time. Step down; don't drop.
- **Common mistakes (draft):** Letting go without a step under you; Holding your breath. **Care (draft):** Use a box to get on and off. Stop before your grip fails.
- **Alternatives:** Wrist Curl, Wrist Roller (proposed)
- **Sources:** [Exploring forearm muscle coordination and training applications of various grip positions during maximal isometric finger dead-hangs in rock climbers (Ferrer-Uris, 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10249616/); [Stronger by Science: grip training](https://www.strongerbyscience.com/grip/)

#### Plate Pinch Hold

- **Aliases:** Plate Pinch
- **Mainly works:** Forearm flexors and grip. **Also works:** Forearm extensors
- **Equipment:** Other, needs weight plates. **Pattern:** None. **Level:** intermediate. **Group in the app:** Forearms. **Measured in:** time
- **Already in the library:** no
- **Why:** A thumb and finger pinch, unlike any bar hold. Blocked because it is measured in seconds. The source is a coaching article.
- **How (draft):** Stand next to a smooth plate set on its edge. Grip it between your thumb and fingers. Lift it just off the floor and hold. Put it down before it slips.
- **Common mistakes (draft):** Hooking the fingers through a hole; Holding until it falls. **Care (draft):** Keep your feet out from under the plate. Start with a light plate.
- **Alternatives:** Wrist Roller (proposed), Wrist Curl
- **Sources:** [Stronger by Science: grip training](https://www.strongerbyscience.com/grip/)

#### Farmer's Carry

- **Aliases:** Farmer's Walk, Farmer Walk
- **Mainly works:** Forearm flexors and grip, Lower back. **Also works:** Traps (upper), Obliques, Abs
- **Equipment:** Dumbbell. **Pattern:** loaded carry (new). **Level:** beginner. **Group in the app:** Full body. **Measured in:** distance
- **Already in the library:** no
- **Why:** Not a duplicate: no carry exists. Blocked because it is measured in distance or time.
- **How (draft):** Stand between two dumbbells and lift them with a flat back. Stand tall with your arms at your sides. Walk with short, steady steps. Stop, then set the weights down with control.
- **Common mistakes (draft):** Leaning forward; Taking long, fast steps; Letting the weights swing. **Care (draft):** Clear your path first. Put the weights down before your grip gives out.
- **Alternatives:** Dumbbell Shrug (proposed), Suitcase Carry (proposed)
- **Sources:** [The Quantification of Muscle Activation During the Loaded Carry Movement Pattern (Ellestad, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11042841/); [NSCA Coach: Increase Hip and Trunk Stability with Loaded Carries for Injury Prevention, Rehabilitation, and Performance](https://www.nsca.com/education/articles/nsca-coach/increase-hip-and-trunk-stability-with-loaded-carries/)

#### Suitcase Carry

- **Aliases:** One-Sided Farmer's Carry
- **Mainly works:** Obliques, Lower back. **Also works:** Forearm flexors and grip, Abs, Side glutes (abductors)
- **Equipment:** Dumbbell. **Pattern:** loaded carry (new). **Level:** beginner. **Group in the app:** Core. **Measured in:** distance
- **Already in the library:** no
- **Why:** One-sided, so the trunk resists side bending, unlike the two-handed carry. Blocked because it is measured in distance or time.
- **How (draft):** Hold one dumbbell at your side like a suitcase. Stand tall with level shoulders. Walk slowly without leaning to either side. Turn around, swap hands and repeat.
- **Common mistakes (draft):** Leaning away from the weight; Hiking one shoulder up; Walking too fast. **Care (draft):** Start light enough to stay upright. Clear your path first.
- **Alternatives:** Farmer's Carry (proposed), Pallof Press, Dumbbell Side Bend (proposed)
- **Sources:** [The Quantification of Muscle Activation During the Loaded Carry Movement Pattern (Ellestad, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11042841/); [NSCA Coach: Increase Hip and Trunk Stability with Loaded Carries for Injury Prevention, Rehabilitation, and Performance](https://www.nsca.com/education/articles/nsca-coach/increase-hip-and-trunk-stability-with-loaded-carries/)

#### Band Hip Flexion

- **Aliases:** Banded Hip Flexion, Band Psoas March
- **Mainly works:** Hip flexors. **Also works:** Abs
- **Equipment:** Band. **Pattern:** hip flexion (new). **Level:** beginner. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** A trial supports band training for hip flexor strength. Blocked because a band has no honest load in kg.
- **How (draft):** Fix a band low behind you and loop it round one ankle or foot. Stand tall and hold a support. Lift your knee to about hip height. Return slowly.
- **Common mistakes (draft):** Letting the band snap the leg back; Leaning back. **Care (draft):** Check the band for tears and that the anchor holds. Stop if you feel sharp pain.
- **Alternatives:** Cable Hip Flexion (proposed), Hanging Knee Raise (proposed)
- **Sources:** [Large strengthening effect of a hip-flexor training programme: a randomized controlled trial (Thorborg, 2016)](https://pubmed.ncbi.nlm.nih.gov/25796586/); [Hip Flexor Muscle Activation During Common Rehabilitation and Strength Exercises (Juan, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11546833/)

#### Lateral Band Walk

- **Aliases:** Banded Side Step, Banded Lateral Walk
- **Mainly works:** Side glutes (abductors). **Also works:** Glutes
- **Equipment:** Band. **Pattern:** Hip abduction. **Level:** beginner. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** Not a duplicate, and one study reported very high side glute activity. Blocked because a band has no honest load in kg.
- **How (draft):** Place a loop band above your knees or ankles. Bend your knees slightly. Step sideways and keep tension on the band. Take the same number of steps back.
- **Common mistakes (draft):** Letting the knees fall in; Dragging the feet together; Rocking side to side. **Care (draft):** Check the band for tears. Stop if you feel sharp pain.
- **Alternatives:** Side-Lying Hip Abduction (proposed), Pelvic Drop (proposed), Cable Hip Abduction
- **Sources:** [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/)

#### Side Plank

- **Aliases:** Side Bridge, Forearm Side Plank
- **Mainly works:** Obliques. **Also works:** Side glutes (abductors), Lower back, Deep abs
- **Equipment:** Bodyweight. **Pattern:** None. **Level:** beginner. **Group in the app:** Core. **Measured in:** time
- **Already in the library:** no
- **Why:** One side works at a time, so it isn't the plank. Already postponed because it is measured in seconds.
- **How (draft):** Lie on your side with your elbow under your shoulder. Stack or stagger your feet. Lift your hips into a straight line. Hold, breathing normally, then swap sides.
- **Common mistakes (draft):** Letting the hips drop; Rolling the chest to the floor; Holding your breath. **Care (draft):** Bend your knees to make it easier. Stop if your shoulder hurts.
- **Alternatives:** Plank, Pallof Press, Dumbbell Side Bend (proposed)
- **Sources:** [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/)

#### Abdominal Hollowing

- **Aliases:** Abdominal Drawing-In, Drawing-In Maneuver
- **Mainly works:** Deep abs. **Also works:** Obliques
- **Equipment:** Bodyweight. **Pattern:** None. **Level:** beginner. **Group in the app:** Core. **Measured in:** time
- **Already in the library:** no
- **Why:** The only candidate aimed mainly at the deep abs. Blocked because it is a timed hold with no load.
- **How (draft):** Lie on your back with your knees bent. Breathe out gently. Draw your lower belly in towards your spine. Hold while breathing normally, then relax.
- **Common mistakes (draft):** Holding your breath; Moving the pelvis; Sucking in as hard as possible. **Care (draft):** Keep it gentle. Stop if you feel dizzy.
- **Alternatives:** Dead Bug, Bird Dog
- **Sources:** [Medical Science Monitor, clinical research on abdominal hollowing and bracing (17 April 2026)](https://medscimonit.com/abstract/full/idArt/952117)

#### Hollow Body Hold

- **Aliases:** Hollow Hold
- **Mainly works:** Abs. **Also works:** Obliques, Hip flexors, Deep abs
- **Equipment:** Bodyweight. **Pattern:** Anti-extension (plank). **Level:** intermediate. **Group in the app:** Core. **Measured in:** time
- **Already in the library:** no
- **Why:** A face-up hold that no built-in has. Already postponed because it is measured in seconds. The review covers the similar V-sit, not this hold.
- **How (draft):** Lie on your back and press your lower back into the floor. Lift your shoulders and legs a little. Stretch your arms overhead. Hold while breathing.
- **Common mistakes (draft):** Letting the lower back lift; Raising the legs too high; Holding your breath. **Care (draft):** Bend your knees to make it easier. Stop if you feel sharp pain.
- **Alternatives:** Plank, Dead Bug, Lying Leg Raise
- **Sources:** [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/)
