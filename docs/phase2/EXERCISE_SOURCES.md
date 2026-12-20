# Exercise catalogue: sources, licences and findings

**Status: proposal, not approved.** Nothing here is in the database or the seed. The data is in `src/lib/exercise-targets.ts` (muscles for the 128 built-ins) and `prototypes/body-map/proposed-exercises.json` (65 candidates: 55 "add", 10 "needs-decision").

All instructions, mistakes and cautions were written for this project. No text, photo, illustration or dataset was copied. The instructions, difficulty levels and cautions are general coaching knowledge, not taken from the cited sources, and no qualified trainer or clinician has reviewed them.

## Licences and terms (all read 2026-12-19)

| Source | What the terms allow | Conclusion | Read how |
|---|---|---|---|
| [ExRx.net terms](https://exrx.net/Notes/Legal), [licensing](https://exrx.net/Store/Other/Licensing) | Copying and scraping are prohibited, including for AI training. The exercise database and its categories are claimed as a proprietary compilation. Use in an app needs a paid licence | **Don't use** without a licence. Not a source for any record here | **Search summary only.** Opening the site returned 403 |
| [ACE terms](https://www.acefitness.org/legal/terms-of-use/) | Personal use only. Copying or commercial use needs written consent. Scraping and AI aren't mentioned. No date shown | **Cite and link only.** Copy no text or images | Opened |
| wger: [repository](https://github.com/wger-project/wger), [licence list](https://wger.de/api/v2/license/) | Code AGPL-3.0-or-later. Exercise data is licensed per entry: the entries sampled were CC BY-SA 3.0 and 4.0. The list also has CC BY 4.0, CC0 and ODbL | **Usable only entry by entry**, with attribution, and share-alike for adapted CC BY-SA material. Not used | Opened. The terms page was blocked by a bot check |
| [free-exercise-db](https://github.com/yuhonas/free-exercise-db) | JSON under the Unlicense. Its README warns not to assume the images are public domain | **Don't use the images.** Text: avoid, because the origin is unproven | Opened |
| Its upstream, [wrkout/exercises.json](https://github.com/wrkout/exercises.json) | Unlicense, "public domain". Doesn't say where the text or images came from | Same | Opened |
| [free-exercise-db issue 13](https://github.com/yuhonas/free-exercise-db/issues/13) | Ownership is unresolved. One commenter suspects that some images came from ExRx; nobody confirmed it | Supports avoiding the images | Opened |
| Journal papers | Each has its own licence | Facts cited, nothing copied | See below |

This is a reading of the published terms, not legal advice.

## How strong the evidence is

- Most sources are EMG studies: small groups, mostly healthy young adults. EMG shows how active a muscle is, not how much it grows.
- Targets for the **existing** 128 are a conservative judgement by movement pattern, checked against these sources where they apply. They aren't cited one by one.
- "Upper", "middle" and "lower" are leans, never isolation.
- "Middle chest" marks the nine flat presses and flies. It means a flat angle that leans neither up nor down, and is this project's convention, not a measured finding.
- Weakly supported records: Wrist Roller (encyclopedia article), Plate Pinch Hold and Tib Bar Raise (coaching articles), Cable Internal Rotation (the abstract gives no figure for that arm position), Turkish Get-Up (only shoulder muscles were measured), Cable Hip Flexion and Decline Dumbbell Fly (inferred from related exercises). The `reason` field says so in each case.

Where the evidence disagrees with common belief:

- **Brachioradialis:** one study of 10 bodybuilders found it slightly *more* active with palms up than palms down. Reverse curls keep it as primary mainly because the biceps does less.
- **Soleus:** in a 12-week trial it grew about the same from standing and seated calf raises. Seated raises lean towards it because the gastrocnemius does less. Standing raises therefore list both as primary.
- **Upright row:** one study shows good side delt and trap activity with a wide grip; an ACE study ranked it low.
- **Clamshell:** a review found low to moderate side glute activity.

## Sources used

"Opened" means the page was read by an automated reader; for two long reviews (PMC11546833, PMC7727410) and PMC7345922, only the first part. "Abstract" means the abstract was read through the NCBI service. "Search" means only a search summary was seen, so check these before relying on them.

| Source | Used for | Read how |
|---|---|---|
| [Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles (Ekstrom, 2003)](https://pubmed.ncbi.nlm.nih.gov/12774999/) | Barbell Shrug, Dumbbell Shrug, Prone Dumbbell Y Raise | Abstract |
| [Integrating shoulder and core exercises when rehabilitating athletes performing overhead activities (Brumitt, 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2953337/) | Prone Dumbbell Y Raise, Chest-Supported Dumbbell Row, Side-Lying Dumbbell External Rotation, Dumbbell Scaption Raise, Kettlebell Row | Opened |
| [ACE ProSource: Dynamite Delts: ACE Research Identifies Top Shoulder Exercises](https://www.acefitness.org/continuing-education/prosource/september-2014/4972/dynamite-delts-ace-research-identifies-top-shoulder-exercises/) | Chest-Supported Dumbbell Row, Barbell Upright Row, Kettlebell Shoulder Press | Opened |
| [Effect of grip width on electromyographic activity during the upright row (McAllister, 2013)](https://pubmed.ncbi.nlm.nih.gov/22362088/) | Barbell Upright Row | Abstract |
| [Electromyographic analysis of the rotator cuff and deltoid musculature during common shoulder external rotation exercises (Reinold, 2004)](https://pubmed.ncbi.nlm.nih.gov/15296366/) | Cable External Rotation, Side-Lying Dumbbell External Rotation | Abstract |
| [Electromyographic Analysis of the Shoulder Girdle Musculature During External Rotation Exercises (Alizadehkhaiyat, 2015)](https://pubmed.ncbi.nlm.nih.gov/26740950/) | Cable External Rotation, Side-Lying Dumbbell External Rotation | Abstract |
| [Electromyographic analysis of shoulder girdle muscles during common internal rotation exercises (Alizadehkhaiyat, 2015)](https://pubmed.ncbi.nlm.nih.gov/26491615/) | Cable Internal Rotation | Abstract |
| [Serratus anterior muscle activity during selected rehabilitation exercises (Decker, 1999)](https://pubmed.ncbi.nlm.nih.gov/10569366/) | Dumbbell Scaption Raise, Push-Up Plus, Lying Dumbbell Serratus Punch | Abstract |
| [Relative balance of serratus anterior and upper trapezius muscle activity during push-up exercises (Ludewig, 2004)](https://pubmed.ncbi.nlm.nih.gov/14977678/) | Push-Up Plus | Abstract |
| [Serratus anterior or pectoralis minor: Which muscle has the upper hand during protraction exercises? (Castelein, 2016)](https://pubmed.ncbi.nlm.nih.gov/26749459/) | Lying Dumbbell Serratus Punch | Abstract |
| [Electromyographic activity of the pectoralis major in bench press variants: systematic review (Applied Sciences, 2023)](https://www.mdpi.com/2076-3417/13/8/5203) | Decline Dumbbell Fly, Decline Machine Chest Press | Search |
| [Dumbbell versus cable lateral raises for lateral deltoid hypertrophy: an experimental study (Larsen, 2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12277279/) | Machine Lateral Raise | Search |
| [Biceps Brachii and Brachioradialis Excitation in Biceps Curl Exercise: Different Handgrips, Different Synergy (Coratella, 2023)](https://pubmed.ncbi.nlm.nih.gov/36976950/) | Zottman Curl, Cable Reverse Curl | Abstract |
| [Differences in electromyographic activity of biceps brachii and brachioradialis while performing three variants of curl (Marcolin, 2018)](https://pmc.ncbi.nlm.nih.gov/articles/PMC6047503/) | Zottman Curl, Cable Reverse Curl | Opened |
| [Wikipedia: Wrist roller](https://en.wikipedia.org/wiki/Wrist_roller) | Wrist Roller | Opened |
| [Effect of 12 weeks of wrist and forearm training on high school baseball players (Szymanski, 2004)](https://pubmed.ncbi.nlm.nih.gov/15320673/) | Dumbbell Wrist Curl, Dumbbell Reverse Wrist Curl | Abstract |
| [Exploring forearm muscle coordination and training applications of various grip positions during maximal isometric finger dead-hangs in rock climbers (Ferrer-Uris, 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10249616/) | Dead Hang | Search |
| [Stronger by Science: grip training](https://www.strongerbyscience.com/grip/) | Dead Hang, Plate Pinch Hold | Search |
| [The Quantification of Muscle Activation During the Loaded Carry Movement Pattern (Ellestad, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11042841/) | Farmer's Carry, Suitcase Carry | Opened |
| [NSCA Coach: Increase Hip and Trunk Stability with Loaded Carries for Injury Prevention, Rehabilitation, and Performance](https://www.nsca.com/education/articles/nsca-coach/increase-hip-and-trunk-stability-with-loaded-carries/) | Farmer's Carry, Suitcase Carry | Search |
| [Comparison of Muscle Activity in Three Single-Joint, Hip Extension Exercises in Resistance-Trained Women (Andersen, 2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8057707/) | Back Extension, Machine Back Extension | Opened |
| [Electromyographical Differences Between the Hyperextension and Reverse-Hyperextension (Cuthbert, 2021)](https://pubmed.ncbi.nlm.nih.gov/34027916/) | Back Extension, Reverse Hyperextension | Abstract |
| [Core Muscle Activity During Physical Fitness Exercises: A Systematic Review (Oliva-Lozano, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7345922/) | Prone Back Extension, Side Plank, Stir the Pot, Hollow Body Hold, Kettlebell Deadlift | Opened |
| [Neuromuscular Evaluation of Trunk-Training Exercises (Konrad, 2001)](https://pmc.ncbi.nlm.nih.gov/articles/PMC155519/) | Prone Back Extension, Dumbbell Side Bend | Opened |
| [Biomechanical Comparison of the Reverse Hyperextension Machine and the Hyperextension Exercise (Lawrence, 2019)](https://pubmed.ncbi.nlm.nih.gov/30946266/) | Reverse Hyperextension | Abstract |
| [Hip Flexor Muscle Activation During Common Rehabilitation and Strength Exercises (Juan, 2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11546833/) | Cable Hip Flexion, Band Hip Flexion | Opened |
| [Large strengthening effect of a hip-flexor training programme: a randomized controlled trial (Thorborg, 2016)](https://pubmed.ncbi.nlm.nih.gov/25796586/) | Cable Hip Flexion, Band Hip Flexion | Abstract |
| [Electromyographic analysis of traditional and nontraditional abdominal exercises: implications for rehabilitation and training (Escamilla, 2006)](https://pubmed.ncbi.nlm.nih.gov/16649890/) | Hanging Knee Raise | Abstract |
| [American Council on Exercise (ACE)-sponsored Study Reveals Best and Worst Abdominal Exercises](https://www.acefitness.org/about-ace/press-room/press-releases/246/american-council-on-exercise-ace-sponsored-study) | Captain's Chair Knee Raise | Search |
| [Core muscle activation during Swiss ball and traditional abdominal exercises (Escamilla, 2010)](https://pubmed.ncbi.nlm.nih.gov/20436242/) | Crunch, Sit-Up, Stability Ball Rollout | Abstract |
| [An electromyographic analysis of commercial and common abdominal exercises: implications for rehabilitation and training (Escamilla, 2006)](https://pubmed.ncbi.nlm.nih.gov/16494072/) | Crunch, Sit-Up | Abstract |
| [Hinge Health: How to Do Tibialis Raises](https://www.hingehealth.com/gb/en/resources/articles/tibialis-raises/) | Tibialis Raise | Opened |
| [StrengthLog: How to Train Your Tibialis Anterior: Exercises and Workout](https://www.strengthlog.com/tibialis-anterior-exercises-workout/) | Tib Bar Raise | Opened |
| [Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training (Kinoshita, 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835/) | Dumbbell Seated Calf Raise, Bodyweight Standing Calf Raise | Search |
| [EMG evaluation of hip adduction exercises for soccer players: implications for exercise selection in prevention and treatment of groin injuries (Serner, 2014)](https://pubmed.ncbi.nlm.nih.gov/23511698/) | Copenhagen Adduction, Cable Hip Adduction | Abstract |
| [The Neuromuscular Effects of the Copenhagen Adductor Exercise: A Systematic Review (Schaber, 2021)](https://pubmed.ncbi.nlm.nih.gov/34631242/) | Copenhagen Adduction | Abstract |
| [Adductor longus activation during common hip exercises (Delmore, 2014)](https://pubmed.ncbi.nlm.nih.gov/23945760/) | Side-Lying Hip Adduction, Dumbbell Side Lunge | Abstract |
| [ACE Exercise Library: Side Lunge](https://www.acefitness.org/resources/everyone/exercise-library/50/side-lunge/) | Dumbbell Side Lunge | Opened |
| [A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments (Moore, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410/) | Side-Lying Hip Abduction, Pelvic Drop, Lateral Step-Up, Lateral Band Walk, Single-Leg Glute Bridge | Opened |
| [An examination of the gluteal muscle activity associated with dynamic hip abduction and hip external rotation exercise: a systematic review (Macadam, 2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4595911/) | Side-Lying Hip Abduction, Side Plank Hip Abduction | Opened |
| [Electromyographic activity in the gluteus medius, gluteus maximus, biceps femoris, vastus lateralis, vastus medialis and rectus femoris during the Monopodal Squat, Forward Lunge and Lateral Step-Up exercises (Muyor, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7112217/) | Lateral Step-Up, Barbell Lunge, Bodyweight Reverse Lunge | Abstract |
| [Gluteus Maximus Activation during Common Strength and Hypertrophy Exercises: A Systematic Review (Neto, 2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7039033/) | Lateral Step-Up, Kettlebell Deadlift, Belt Squat, Barbell Lunge, Bodyweight Reverse Lunge | Opened |
| [Electromyographic analysis of gluteus medius and gluteus maximus during rehabilitation exercises (Boren, 2011)](https://pubmed.ncbi.nlm.nih.gov/22034614/) | Side Plank Hip Abduction | Abstract |
| [ACE Exercise Library: Kneeling Wood Chop](https://www.acefitness.org/resources/everyone/exercise-library/340/kneeling-wood-chop/) | Cable Woodchop | Opened |
| [Core Muscle Activity, Exercise Preference, and Perceived Exertion during Core Exercise with Elastic Resistance versus Machine (Vinstrup, 2015)](https://pubmed.ncbi.nlm.nih.gov/26557405/) | Cable Woodchop, Machine Torso Rotation | Abstract |
| [Medical Science Monitor, clinical research on abdominal hollowing and bracing (17 April 2026)](https://medscimonit.com/abstract/full/idArt/952117) | Abdominal Hollowing | Search |
| [Electromyographical Comparison of Muscle Activation Patterns Across Three Commonly Performed Kettlebell Exercises (Lyons, 2017)](https://pubmed.ncbi.nlm.nih.gov/28394829/) | Kettlebell Clean, Kettlebell Snatch | Abstract |
| [A descriptive analysis of shoulder muscle activities during individual stages of the Turkish Get-Up exercise (St-Onge, 2019)](https://pubmed.ncbi.nlm.nih.gov/30691756/) | Turkish Get-Up | Abstract |
| [Electromyographic analysis of shoulder-complex muscles performing overhead presses with dumbbell, kettlebell, and bottom-up kettlebell (Busch, 2024)](https://pubmed.ncbi.nlm.nih.gov/38432822/) | Kettlebell Shoulder Press | Abstract |
| [Comparison of different rowing exercises: trunk muscle activation and lumbar spine motion, load, and stiffness (Fenwick, 2009)](https://pubmed.ncbi.nlm.nih.gov/19197209/) | Kettlebell Row | Abstract |
| [Activity of Trunk and Lower Extremity Musculature: Comparison Between Parallel Back Squats and Belt Squats (Joseph, 2020)](https://pubmed.ncbi.nlm.nih.gov/32269663/) | Belt Squat | Abstract |
| [Muscle activation during various hamstring exercises (McAllister, 2014)](https://pubmed.ncbi.nlm.nih.gov/24149748/) | Glute-Ham Raise | Abstract |

## Findings in the existing library

No exact duplicates. Nothing below was changed.

**Muscle group looks inconsistent**

| Record | Group now | Issue |
|---|---|---|
| Dumbbell Pullover | BACK | A 2026 review ([abstract](https://pubmed.ncbi.nlm.nih.gov/42647355/)) says it favours the chest over the lats. Mapped to both, chest first. The pattern `shoulder_extension` still fits the movement |
| Machine Hip Adduction | OTHER | Correct muscle, but there is no adductor group. The new adductor and hip flexor records share this limit |
| Trap-Bar Deadlift, Sumo Deadlift | BACK | Mainly glutes, quads and lower back. Consistent with Deadlift, but they count as back work |
| Romanian and Stiff-Leg Deadlift | HAMSTRINGS | Sensible, but it splits the hinge family from Deadlift (BACK) |
| Dip, Close-Grip Bench Press, Close-Grip Push-Up | TRICEPS | Acceptable. The chest is also a primary target |
| Bird Dog | CORE | The lower back is a main target, and `muscles.ts` files that under BACK |
| Kettlebell Swing | FULL_BODY | Mainly glutes and hamstrings |

**Near-duplicates to keep an eye on**

- Romanian Deadlift and Stiff-Leg Deadlift.
- Dumbbell Squat, Dumbbell Goblet Squat and Kettlebell Goblet Squat.
- Split Squat and Bulgarian Split Squat.
- Forward, Reverse and Walking Lunge.
- Machine High Row and Chest-Supported Row (both machines).

**Pattern oddities**

- `dip`, `knee_extension` and `hip_hinge_ballistic` have one member each, so they offer no alternatives. The kettlebell clean and snatch would fix the last one.
- Machine Hip Adduction, Wrist Curl, Reverse Wrist Curl and Russian Twist have no pattern. If the proposals are accepted, they fit `hip_adduction`, `wrist_flexion`, `wrist_extension` and `trunk_rotation`. Without that, the two wrist patterns would have one member each.
- Bird Dog sits in `anti_extension`, although it trains the back of the trunk.
- Decline Push-Up is in `incline_press`. That matches the angle, but it was mapped to the whole chest because no source here measured it.
- Plank is logged in reps, although it is a timed hold.
- `EQUIPMENT_DETAIL` has no entry for the preacher machine, decline bench or pull-up bar, so the app can call those available when they may not be.
- The header comment in `movement-patterns.ts` still says 47 built-ins.

## Considered and rejected

| Candidate | Reason |
|---|---|
| Low-to-high and high-to-low cable fly, cable crossover | Already aliases of Cable Fly |
| Chest dip (leaning forward) | A lean variant of Dip |
| Pendlay row, wide or close-grip pulldown | Already aliases |
| Sumo squat, cross-body hammer curl, toes-in or toes-out calf raise | Stance or grip variants |
| Prone T raise, incline rear delt raise, dumbbell rear delt row | Too close to Rear Delt Fly or the proposed chest-supported dumbbell row |
| Seated Machine Row | Too close to Chest-Supported Row (machine) |
| Bent-knee calf raise | A variant of the standing calf raise. The seated dumbbell version covers the soleus |
| Assisted pull-up and assisted dip | Earlier rule: assistance would be read as load |
| Clamshell | Weak evidence, and it is usually loaded with a band |
| Adductor ball squeeze | An isometric hold measured in seconds |
| Dumbbell pronation and supination | No muscle ID exists for the pronators or supinator |
| Kettlebell halo, kettlebell windmill | No credible source for specific muscles: ACE lists only broad areas, and the windmill rests on a coaching article |
| Landmine press, landmine rotation, Cossack squat | Only blog-level support for the muscle claims |
| Reverse Nordic curl, sissy squat | No direct muscle study was found, and quads are well covered |
| Stomach vacuum | Merged into Abdominal Hollowing |
| Barbell clean, snatch, jerk | Technical lifts outside the gaps this review was asked to fill |

## Decisions for the owner

1. Accept, cut or change the 55 "add" records. None may be seeded without approval.
2. Exercises measured in time or distance (7 records) need the postponed migration.
3. Band exercises (2 records) need a decision on how to record resistance.
4. Dumbbell Scaption Raise: a separate record, or an alias of the lateral raise?
5. Whether exercise instructions may be shown at all. CR-0020 rejected them for now because content ownership was undecided.
