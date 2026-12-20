# Exercise shortlist: 15 additions

**Proposal. Nothing has been added to the app or its database.** Adding any of these needs the owner's approval, a qualified reviewer, and then a separate approval to seed them. Written by `catalogue-report.cjs` from the data files.

Chosen from the 22 high-priority candidates to fill muscles that nothing, or almost nothing, trains today. All are counted in repetitions, and in kg where loaded, so the app can record them as it is.

## What was checked

- **Not already there:** no name or alias matches any of the 128 built-in exercises or their aliases, using the app's own name matching (word order, spacing, plurals, abbreviations). Neither permanent account has a custom exercise with any of these names.
- **One alias was removed:** "Standing Toe Raise" for Tibialis Raise, as people also use it for a calf raise.
- **Muscles:** compared again with the abstract of each cited study. "Evidence" below is how well the sources support the *main* muscle.
- **Equipment:** each fits a kind the app already has. Four also need something a gym list can't confirm, shown as "needs".
- **Sources:** facts are cited, and nothing is copied. The journals and ACE keep their copyright; that doesn't stop anyone citing them. The instructions are original wording.
- **Instructions:** read again against the sources, and nothing contradicts them. **That isn't a professional review.** Every entry needs a qualified person before its instructions are shown; the last column says what to look at first.

## The shortlist

| # | Exercise | Mainly works | Also works | Equipment | Evidence | What the sources show | For the qualified reviewer |
|---|---|---|---|---|---|---|---|
| 1 | Dumbbell Shrug | Traps (upper) | Forearm flexors and grip | Dumbbell | Strong | A one-arm shrug gave the highest upper trap activity of 10 exercises. This is the two-arm form | Grip as a secondary muscle is general knowledge, not measured |
| 2 | Barbell Shrug | Traps (upper) | Forearm flexors and grip | Barbell | Strong | As above. The study didn't use a barbell | As above |
| 3 | Prone Dumbbell Y Raise | Traps (lower) | Rear delts, Rotator cuff | Dumbbell; needs an incline bench | Strong | The face-down overhead raise gave the highest lower trap activity, and high middle trap activity | Bench angle; add the middle traps as a secondary muscle? Shoulder pain caution |
| 4 | Chest-Supported Dumbbell Row | Lats, Traps (middle) | Rhomboids, Rear delts, Side delts, Biceps, Brachialis | Dumbbell; needs an incline bench | Moderate | Supports the rear shoulders and middle traps. The lats are inferred from other rows | The lats as a main muscle |
| 5 | Cable External Rotation | Rotator cuff | Rear delts | Cable | Moderate | Standing rotation was measured, with less rotator cuff activity than lying on the side | Used in rehabilitation: wording mustn't read as treatment |
| 6 | Side-Lying Dumbbell External Rotation | Rotator cuff | Rear delts, Traps (middle) | Dumbbell | Strong | Gave the highest activity in two rotator cuff muscles of 7 exercises | Rehabilitation wording; a towel under the elbow, as in the study? |
| 7 | Push-Up Plus | Serratus, Chest | Triceps, Front delts | Bodyweight | Strong | Among the highest serratus activity in two studies | The chest as a main muscle is inferred from the push-up part |
| 8 | Back Extension | Lower back, Glutes | Hamstrings | Bodyweight; needs a back extension bench | Moderate | Lower back, glutes and hamstrings were all measured. Which one leads isn't settled | **Back caution**, and whether the glutes are a main muscle |
| 9 | Hanging Knee Raise | Abs, Hip flexors | Obliques, Forearm flexors and grip | Bodyweight; needs a pull-up bar | Moderate | High abdominal and oblique activity, measured in arm straps, not from the hands. Hip flexors are inferred | **Back caution**: the study warns about similar exercises for people with low back problems |
| 10 | Crunch | Abs | Obliques | Bodyweight | Strong | High upper and lower abdominal activity | Neck and back caution |
| 11 | Tibialis Raise | Shins | — | Bodyweight | Weak | A physiotherapy company's article, no study. The movement itself is what this muscle does | Replace the source with a study or textbook |
| 12 | Cable Hip Adduction | Inner thighs | — | Cable | Moderate | The same movement with an elastic band was high intensity. The cable wasn't tested | That band results carry over to a cable |
| 13 | Side-Lying Hip Abduction | Side glutes (abductors) | — | Bodyweight | Strong | Two reviews. Turning the hip in gave high side-glute activity | Whether to say to turn the leg in slightly |
| 14 | Dumbbell Side Lunge | Quads, Glutes | Inner thighs, Side glutes (abductors) | Dumbbell | Moderate | Inner thigh activity was measured, and was below side-lying adduction. Quads and glutes are inferred | Quads and glutes as main muscles; knee caution |
| 15 | Cable Woodchop | Obliques | Abs, Deep abs | Cable | Weak | No study of the chop itself. Loaded torso twists worked the obliques | **Back caution**, and the oblique claim |

**Look at first:** Cable Woodchop and Tibialis Raise (weak sources), and Back Extension, Hanging Knee Raise and Cable Woodchop (back cautions). If a shorter list is wanted, leave out Cable Woodchop and one of the two shrugs.

## Alternatives, and what they need in the code

The app offers alternatives by movement pattern, so a new exercise needs a pattern with at least two exercises in it.

| Exercise | Pattern | Alternatives (only ones that exist or are on this list) |
|---|---|---|
| Dumbbell Shrug | shrug (new) | Barbell Shrug |
| Barbell Shrug | shrug (new) | Dumbbell Shrug |
| Prone Dumbbell Y Raise | None | Rear Delt Fly, Reverse Pec Deck, Face Pull |
| Chest-Supported Dumbbell Row | Row | Chest-Supported Row, One-Arm Dumbbell Row, Seated Cable Row, Inverted Row |
| Cable External Rotation | shoulder external rotation (new) | Side-Lying Dumbbell External Rotation, Face Pull |
| Side-Lying Dumbbell External Rotation | shoulder external rotation (new) | Cable External Rotation, Face Pull |
| Push-Up Plus | None yet: nothing else on this list trains it | Push-Up |
| Back Extension | None yet: nothing else on this list trains it | Good Morning |
| Hanging Knee Raise | Trunk flexion | Hanging Leg Raise, Lying Leg Raise, Reverse Crunch |
| Crunch | Trunk flexion | Cable Crunch, Decline Crunch, Reverse Crunch |
| Tibialis Raise | None yet: nothing else on this list trains it | None |
| Cable Hip Adduction | hip adduction (new), with Machine Hip Adduction moved into it | Machine Hip Adduction |
| Side-Lying Hip Abduction | Hip abduction | Machine Hip Abduction, Cable Hip Abduction |
| Dumbbell Side Lunge | Single-leg squat or lunge | Forward Lunge, Reverse Lunge, Split Squat, Step-Up |
| Cable Woodchop | trunk rotation (new), with Russian Twist moved into it | Pallof Press, Russian Twist |

Where the pattern is "None", the app would offer nothing by itself, so those alternatives would appear only as "similar" suggestions, if that's built.

## Left out of the 22

| Exercise | Why not now |
|---|---|
| Copenhagen Adduction | Advanced, and can cause strong soreness. Cable Hip Adduction covers the muscle |
| Cable Hip Flexion | The sources don't test the cable version. Hanging Knee Raise covers the muscle |
| Pelvic Drop | Side-Lying Hip Abduction covers the muscle, and is better known |
| Dumbbell Seated Calf Raise | The soleus is already covered |
| Kettlebell Clean, Kettlebell Shoulder Press, Kettlebell Deadlift | Add equipment choice, not a missing muscle. The clean also needs teaching |

The 10 exercises that wait for a decision are **not** part of this list: see [MEASUREMENT_MODEL.md](MEASUREMENT_MODEL.md).

## Full entries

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

#### Prone Dumbbell Y Raise

- **Aliases:** Incline Dumbbell Y Raise, Prone Y Raise
- **Mainly works:** Traps (lower). **Also works:** Rear delts, Rotator cuff
- **Equipment:** Dumbbell, needs an incline bench. **Pattern:** None. **Level:** intermediate. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** The arms go overhead in line with the lower trap fibres. Rear delt flies go straight out to the side.
- **How (draft):** Lie face down on a low incline bench with light dumbbells hanging down. Point your thumbs up. Raise your arms up and out so your body makes a Y shape. Stop in line with your body, then lower slowly.
- **Common mistakes (draft):** Shrugging towards the ears; Swinging the weights up; Going too heavy. **Care (draft):** Start very light. Stay in a range that is comfortable for your shoulders.
- **Alternatives:** Rear Delt Fly, Reverse Pec Deck, Face Pull
- **Sources:** [Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles (Ekstrom, 2003)](https://pubmed.ncbi.nlm.nih.gov/12774999/); [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/)

#### Chest-Supported Dumbbell Row

- **Aliases:** Incline Dumbbell Row, Incline Bench Dumbbell Row
- **Mainly works:** Lats, Traps (middle). **Also works:** Rhomboids, Rear delts, Side delts, Biceps, Brachialis
- **Equipment:** Dumbbell, needs an incline bench. **Pattern:** Row. **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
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
- **Alternatives:** Push-Up
- **Sources:** [Relative balance of serratus anterior and upper trapezius muscle activity during push-up exercises (Ludewig, 2004)](https://pubmed.ncbi.nlm.nih.gov/14977678/); [Serratus anterior muscle activity during selected rehabilitation exercises (Decker, 1999)](https://pubmed.ncbi.nlm.nih.gov/10569366/)

#### Back Extension

- **Aliases:** Hyperextension, 45-Degree Back Extension, Roman Chair Back Extension
- **Mainly works:** Lower back, Glutes. **Also works:** Hamstrings
- **Equipment:** Bodyweight, needs a back extension bench. **Pattern:** back extension (new). **Level:** beginner. **Group in the app:** Back. **Measured in:** reps
- **Already in the library:** no
- **Why:** No back extension exists, and the lower back is only trained through deadlifts and hinges.
- **How (draft):** Set the pad just below your hip crease and hook your feet in. Cross your arms on your chest. Lower your upper body with a straight back. Lift until your body is in one line.
- **Common mistakes (draft):** Arching hard past straight; Swinging up; Setting the pad too high. **Care (draft):** Move slowly and stop in a straight line. Hold a plate only once bodyweight is easy.
- **Alternatives:** Good Morning
- **Sources:** [Comparison of Muscle Activity in Three Single-Joint, Hip Extension Exercises in Resistance-Trained Women (Andersen, 2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8057707/); [Electromyographical Differences Between the Hyperextension and Reverse-Hyperextension (Cuthbert, 2021)](https://pubmed.ncbi.nlm.nih.gov/34027916/)

#### Hanging Knee Raise

- **Aliases:** Hanging Knee Tuck
- **Mainly works:** Abs, Hip flexors. **Also works:** Obliques, Forearm flexors and grip
- **Equipment:** Bodyweight, needs a pull-up bar. **Pattern:** Trunk flexion. **Level:** beginner. **Group in the app:** Core. **Measured in:** reps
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
- **Alternatives:** none
- **Sources:** [Hinge Health: How to Do Tibialis Raises](https://www.hingehealth.com/gb/en/resources/articles/tibialis-raises/)

#### Cable Hip Adduction

- **Aliases:** Standing Cable Adduction
- **Mainly works:** Inner thighs. **Also works:** nothing listed
- **Equipment:** Cable. **Pattern:** hip adduction (new). **Level:** beginner. **Group in the app:** Other. **Measured in:** reps
- **Already in the library:** no
- **Why:** The existing adduction is a machine. The cited study tested an elastic-band version of the movement.
- **How (draft):** Fix an ankle strap to a low pulley and stand side-on, near leg strapped. Hold a support and step away a little. Pull the strapped leg in and slightly across the other. Return slowly.
- **Common mistakes (draft):** Leaning to swing the leg; Turning the hips; Letting the weight yank the leg out. **Care (draft):** Hold a support the whole time. Stop if you feel sharp pain.
- **Alternatives:** Machine Hip Adduction
- **Sources:** [EMG evaluation of hip adduction exercises for soccer players: implications for exercise selection in prevention and treatment of groin injuries (Serner, 2014)](https://pubmed.ncbi.nlm.nih.gov/23511698/)

#### Side-Lying Hip Abduction

- **Aliases:** Side-Lying Leg Raise
- **Mainly works:** Side glutes (abductors). **Also works:** nothing listed
- **Equipment:** Bodyweight. **Pattern:** Hip abduction. **Level:** beginner. **Group in the app:** Glutes. **Measured in:** reps
- **Already in the library:** no
- **Why:** Existing abductions need a machine or cable. This one needs nothing.
- **How (draft):** Lie on your side with your legs straight and stacked. Keep your top hip facing forward. Lift your top leg, heel first. Lower slowly.
- **Common mistakes (draft):** Rolling the hip backwards; Pointing the toes up; Lifting too high. **Care (draft):** Bend the lower leg for balance. Stop if you feel sharp pain.
- **Alternatives:** Machine Hip Abduction, Cable Hip Abduction
- **Sources:** [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/); [An examination of the gluteal muscle activity associated with dynamic hip abduction and hip external rotation exercise: a systematic review (Macadam, 2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4595911/)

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

#### Cable Woodchop

- **Aliases:** Cable Wood Chop, Cable Chop, High-to-Low Woodchop
- **Mainly works:** Obliques. **Also works:** Abs, Deep abs
- **Equipment:** Cable. **Pattern:** trunk rotation (new). **Level:** intermediate. **Group in the app:** Core. **Measured in:** reps
- **Already in the library:** no
- **Why:** The Pallof press resists rotation; this one makes it against a load. ACE lists the chop only as full body, so the oblique claim rests on loaded torso twists.
- **How (draft):** Set the pulley high and stand side-on to it. Hold the handle with both hands, arms nearly straight. Pull down and across your body as your chest and hips turn. Return slowly.
- **Common mistakes (draft):** Pulling with the arms only; Twisting the back while the hips stay locked; Using too much weight. **Care (draft):** Let your back foot turn with you. Stop if you feel sharp pain.
- **Alternatives:** Pallof Press, Russian Twist
- **Sources:** [ACE Exercise Library: Kneeling Wood Chop](https://www.acefitness.org/resources/everyone/exercise-library/340/kneeling-wood-chop/); [Core Muscle Activity, Exercise Preference, and Perceived Exertion during Core Exercise with Elastic Resistance versus Machine (Vinstrup, 2015)](https://pubmed.ncbi.nlm.nih.gov/26557405/)
