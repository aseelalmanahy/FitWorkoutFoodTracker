# E2E-1218-3: synthetic shared-catalogue foods, inventory and cleanup dry run

Generated 2026-12-18T19:27:33.036Z on `fitdb_test` by `scripts/catalogue-residue-report.cjs`, in one READ ONLY transaction. Nothing was deleted. Removing these rows needs the owner's separate approval.

## Summary

| | Rows | Servings | Logged (FoodEntry) | Created |
|---|---|---|---|---|
| Candidates from `account-data` | 53 | 53 | 0 | 2026-11-06 to 2026-12-18 |
| Candidates from `provider-malformed` | 55 | 55 | 0 | 2026-11-04 to 2026-12-18 |
| **All candidates** | **108** | **108** | **0** | 2026-11-04 to 2026-12-18 |
| Not a candidate: e2e-barcode fixture (`7700000000019`) | 1 | 1 | 0 | 2026-11-16 |

Rows found near the signatures: 109. The earlier count of 109 is these candidates plus e2e-barcode's fixed stand-in product, which every e2e-barcode run reuses (it isn't a leak, and the stand-in recreates it if it's ever removed).

## Expected row counts

| Table | Now | After removing the candidates | Change |
|---|---|---|---|
| Food (all) | 189 | 81 | -108 |
| FoodServing (all) | 237 | 129 | -108 (ON DELETE CASCADE) |
| Food, shared (no owner) | 155 | 47 | -108 |
| FoodServing on shared foods | 203 | 95 | -108 |
| FoodEntry | 382 | 382 | 0 (none points at a candidate) |
| User | 2 | 2 | 0 |

## References and dependencies

Foreign keys into Food and FoodServing:

- `FoodEntry.foodId`: ON DELETE SET NULL
- `FoodServing.foodId`: ON DELETE CASCADE

- FoodEntry rows pointing at any row found: 0; of them, the permanent accounts' (2 found): 0.
- Unlinked FoodEntry snapshots carrying one of these names: 0.
- No other table refers to a food: the only JSON column (`ProgramRun.plan`) holds workout templates. In code, only the two suites, e2e-barcode's fixed code and the stand-in provider name these rows; typed food search returns none of them.

## Every candidate

| # | Suite | Food id | sourceId | Barcode | Name | Created (UTC) | Serving id (label) |
|---|---|---|---|---|---|---|---|
| 1 | provider-malformed | `cmw2kzdg50005vuvkib7jbg4k` | `7793824788719` | `7793824788719` | Generated 7793824788719 | 2026-11-04T20:40:19.925Z | `cmw2kzdg60007vuvkni67yrvi` (100 g) |
| 2 | provider-malformed | `cmw2l92kd0005vuow7do116hf` | `7793825241172` | `7793825241172` | Generated 7793825241172 | 2026-11-04T20:47:52.381Z | `cmw2l92ke0007vuow2qnbexkn` (100 g) |
| 3 | provider-malformed | `cmw2ldwrd0005vus810so06vl` | `7793825466935` | `7793825466935` | Generated 7793825466935 | 2026-11-04T20:51:38.137Z | `cmw2ldwrf0007vus848w62cto` (100 g) |
| 4 | provider-malformed | `cmw2muear0005vu546fhane4f` | `7793827915769` | `7793827915769` | Generated 7793827915769 | 2026-11-04T21:32:26.980Z | `cmw2mueat0007vu54anxyl88j` (100 g) |
| 5 | provider-malformed | `cmw2n9vss0005vuj09ce60gvu` | `7793828638295` | `7793828638295` | Generated 7793828638295 | 2026-11-04T21:44:29.500Z | `cmw2n9vst0007vuj09hybh85k` (100 g) |
| 6 | provider-malformed | `cmw2nver30005vujw1u7fhsgb` | `7793829642625` | `7793829642625` | Generated 7793829642625 | 2026-11-04T22:01:13.839Z | `cmw2nver50007vujww5rxlo3u` (100 g) |
| 7 | provider-malformed | `cmw2sqim60005vu1w9qa96hga` | `7793837812440` | `7793837812440` | Generated 7793837812440 | 2026-11-05T00:17:23.647Z | `cmw2sqim80007vu1w0f3m5xsa` (100 g) |
| 8 | provider-malformed | `cmw2utrzg0005vuugeuzx5t1a` | `7793841323795` | `7793841323795` | Generated 7793841323795 | 2026-11-05T01:15:54.989Z | `cmw2utrzi0007vuug2leheqte` (100 g) |
| 9 | provider-malformed | `cmw2wy4my0005vumgr6oi09bt` | `7793844886033` | `7793844886033` | Generated 7793844886033 | 2026-11-05T02:15:17.243Z | `cmw2wy4n00007vumgyo09ascu` (100 g) |
| 10 | provider-malformed | `cmw2y2rh70005vux8jtphq6ru` | `7793846781771` | `7793846781771` | Generated 7793846781771 | 2026-11-05T02:46:53.083Z | `cmw2y2rha0007vux8h3gfl73i` (100 g) |
| 11 | provider-malformed | `cmw2ygkh40005vuygfw4uas6p` | `7793847425911` | `7793847425911` | Generated 7793847425911 | 2026-11-05T02:57:37.192Z | `cmw2ygkh70007vuygc4xbczap` (100 g) |
| 12 | provider-malformed | `cmw2z04yq0005vukcdyvwqvg1` | `7793848338906` | `7793848338906` | Generated 7793848338906 | 2026-11-05T03:12:50.210Z | `cmw2z04yt0007vukc43kfpgnm` (100 g) |
| 13 | provider-malformed | `cmw2zywtv0005vu9w7xzbrq4j` | `7793849961323` | `7793849961323` | Generated 7793849961323 | 2026-11-05T03:39:52.627Z | `cmw2zywty0007vu9w4nucqokt` (100 g) |
| 14 | provider-malformed | `cmw30i8z70005vugobryeiupn` | `7793850863524` | `7793850863524` | Generated 7793850863524 | 2026-11-05T03:54:54.835Z | `cmw30i8za0007vugotvfnzmpf` (100 g) |
| 15 | provider-malformed | `cmw31p4ud0005vuhg6he8htio` | `7793852864483` | `7793852864483` | Generated 7793852864483 | 2026-11-05T04:28:15.686Z | `cmw31p4uf0007vuhgkq44d9lf` (100 g) |
| 16 | provider-malformed | `cmw31z0900005vuukrobxx1rp` | `7793853325089` | `7793853325089` | Generated 7793853325089 | 2026-11-05T04:35:56.293Z | `cmw31z0920007vuukvg53iqnq` (100 g) |
| 17 | provider-malformed | `cmw32cmkb0005vu1s5nvniqbo` | `7793853960454` | `7793853960454` | Generated 7793853960454 | 2026-11-05T04:46:31.740Z | `cmw32cmkd0007vu1shj4pkcji` (100 g) |
| 18 | provider-malformed | `cmw33k5q20005vu8c8vag0jc6` | `7793855991580` | `7793855991580` | Generated 7793855991580 | 2026-11-05T05:20:22.779Z | `cmw33k5q40007vu8c1ygjxtum` (100 g) |
| 19 | provider-malformed | `cmw3476t20005vulwd1lldmzq` | `7793857066075` | `7793857066075` | Generated 7793857066075 | 2026-11-05T05:38:17.271Z | `cmw3476t40007vulwmov3yxkh` (100 g) |
| 20 | provider-malformed | `cmw354gh80005vuccf9p82pn6` | `7793858618170` | `7793858618170` | Generated 7793858618170 | 2026-11-05T06:04:09.453Z | `cmw354ghb0007vucc733xw1ea` (100 g) |
| 21 | provider-malformed | `cmw35n0su0005vuekocwtt5s4` | `7793859484378` | `7793859484378` | Generated 7793859484378 | 2026-11-05T06:18:35.598Z | `cmw35n0sv0007vueka4fsd4vm` (100 g) |
| 22 | provider-malformed | `cmw360ehj0005vud0vsuowo9l` | `7793860108639` | `7793860108639` | Generated 7793860108639 | 2026-11-05T06:28:59.863Z | `cmw360ehl0007vud0ovgwacgh` (100 g) |
| 23 | provider-malformed | `cmw3m82h90005vu9cwe97xm83` | `7793887340203` | `7793887340203` | Generated 7793887340203 | 2026-11-05T14:02:51.405Z | `cmw3m82ha0007vu9c48lfjesm` (100 g) |
| 24 | provider-malformed | `cmw3og7pe0005vui031nd1wf3` | `7793891079444` | `7793891079444` | Generated 7793891079444 | 2026-11-05T15:05:10.658Z | `cmw3og7pf0007vui0oukzbfk4` (100 g) |
| 25 | provider-malformed | `cmw3pczdn0005vugg56zbug6y` | `7793892608313` | `7793892608313` | Generated 7793892608313 | 2026-11-05T15:30:39.516Z | `cmw3pczdp0007vuggjd6aaofj` (100 g) |
| 26 | provider-malformed | `cmw3q3tbm0005vuusq54w7qap` | `7793893860191` | `7793893860191` | Generated 7793893860191 | 2026-11-05T15:51:31.379Z | `cmw3q3tbo0007vuuswx9c9ocm` (100 g) |
| 27 | provider-malformed | `cmw48v5r70005vud4svovhkip` | `7793925369074` | `7793925369074` | Generated 7793925369074 | 2026-11-06T00:36:40.291Z | `cmw48v5r90007vud42cfyp98q` (100 g) |
| 28 | provider-malformed | `cmw4941lb0005vui0c1zuxwxw` | `7793925783579` | `7793925783579` | Generated 7793925783579 | 2026-11-06T00:43:34.799Z | `cmw4941ld0007vui002otu353` (100 g) |
| 29 | provider-malformed | `cmw4b5nwu0005vuncx11r6ja6` | `7793929218394` | `7793929218394` | Generated 7793929218394 | 2026-11-06T01:40:49.614Z | `cmw4b5nww0007vuncbarlzdrd` (100 g) |
| 30 | provider-malformed | `cmw4hnrl60005vuuknwr9asci` | `7793940140468` | `7793940140468` | Generated 7793940140468 | 2026-11-06T04:42:51.883Z | `cmw4hnrla0007vuuks50wmz7z` (100 g) |
| 31 | provider-malformed | `cmw4hu2ty0005vuasfo2q2c74` | `7793940435018` | `7793940435018` | Generated 7793940435018 | 2026-11-06T04:47:46.390Z | `cmw4hu2u00007vuast483trnt` (100 g) |
| 32 | provider-malformed | `cmw4krpsu0005vubklfq5ajpk` | `7793945363749` | `7793945363749` | Generated 7793945363749 | 2026-11-06T06:09:55.038Z | `cmw4krpsv0007vubkhzjxpif8` (100 g) |
| 33 | provider-malformed | `cmw4zqqyp0005vuegj5do04im` | `7793970512863` | `7793970512863` | Generated 7793970512863 | 2026-11-06T13:09:04.130Z | `cmw4zqqyr0007vuegridc64ij` (100 g) |
| 34 | provider-malformed | `cmw50usom0005vuispm8yem2m` | `7793972381340` | `7793972381340` | Generated 7793972381340 | 2026-11-06T13:40:12.599Z | `cmw50usoo0007vuisizpzw0kj` (100 g) |
| 35 | account-data | `cmw51vc790000vuts8ybiqnau` | `acct-shared-1793974117431` |  | Shared food 1793974117431 | 2026-11-06T14:08:37.510Z | `cmw51vc7a0001vutsc6qphhgz` (100 g) |
| 36 | account-data | `cmw51x1540000vuicwlmsfp01` | `acct-shared-1793974196413` |  | Shared food 1793974196413 | 2026-11-06T14:09:56.489Z | `cmw51x1540001vuicjb14hpyf` (100 g) |
| 37 | account-data | `cmw522gi40000vuf4xj3ia52z` | `acct-shared-1793974449489` |  | Shared food 1793974449489 | 2026-11-06T14:14:09.676Z | `cmw522gi40001vuf4d9d9qjas` (100 g) |
| 38 | account-data | `cmw522yo80000vux82nlukyya` | `acct-shared-1793974473148` |  | Shared food 1793974473148 | 2026-11-06T14:14:33.225Z | `cmw522yo80001vux824wklvfo` (100 g) |
| 39 | account-data | `cmw523izu0000vu0wfmly0n6t` | `acct-shared-1793974499484` |  | Shared food 1793974499484 | 2026-11-06T14:14:59.563Z | `cmw523izu0001vu0wpoptdpx0` (100 g) |
| 40 | account-data | `cmw52436a0000vuus91p7x9rc` | `acct-shared-1793974525632` |  | Shared food 1793974525632 | 2026-11-06T14:15:25.714Z | `cmw52436a0001vuusug2ucxsc` (100 g) |
| 41 | account-data | `cmw524nkm0000vu9gqvt50o82` | `acct-shared-1793974552072` |  | Shared food 1793974552072 | 2026-11-06T14:15:52.150Z | `cmw524nkm0001vu9gkrkd8okn` (100 g) |
| 42 | account-data | `cmw5257vd0000vuec6jr4um6v` | `acct-shared-1793974578381` |  | Shared food 1793974578381 | 2026-11-06T14:16:18.458Z | `cmw5257vd0001vueckha5c1w3` (100 g) |
| 43 | account-data | `cmw526baw0000vu7clyhyji9i` | `acct-shared-1793974629485` |  | Shared food 1793974629485 | 2026-11-06T14:17:09.561Z | `cmw526baw0001vu7casjvtp0a` (100 g) |
| 44 | account-data | `cmw526umg0000vubs47mwn970` | `acct-shared-1793974654525` |  | Shared food 1793974654525 | 2026-11-06T14:17:34.600Z | `cmw526umg0001vubsgyb8wwlr` (100 g) |
| 45 | account-data | `cmw527e490000vug0wd2nsrfk` | `acct-shared-1793974679788` |  | Shared food 1793974679788 | 2026-11-06T14:17:59.866Z | `cmw527e490001vug0gi583sf6` (100 g) |
| 46 | account-data | `cmw527y8f0000vu2ot27ekesa` | `acct-shared-1793974705859` |  | Shared food 1793974705859 | 2026-11-06T14:18:25.936Z | `cmw527y8g0001vu2oeu27ywxt` (100 g) |
| 47 | account-data | `cmw528icv0000vurcgmg6agmi` | `acct-shared-1793974731706` |  | Shared food 1793974731706 | 2026-11-06T14:18:52.016Z | `cmw528icv0001vurci2jtnj82` (100 g) |
| 48 | account-data | `cmw5294fr0000vuaosgxcdfg7` | `acct-shared-1793974760442` |  | Shared food 1793974760442 | 2026-11-06T14:19:20.631Z | `cmw5294fr0001vuaob1p3xkae` (100 g) |
| 49 | account-data | `cmw529oao0000vuvg33z5ygkl` | `acct-shared-1793974786293` |  | Shared food 1793974786293 | 2026-11-06T14:19:46.369Z | `cmw529oao0001vuvg4jwm6hvo` (100 g) |
| 50 | account-data | `cmw52a8gw0000vu14tvhstj79` | `acct-shared-1793974812437` |  | Shared food 1793974812437 | 2026-11-06T14:20:12.513Z | `cmw52a8gw0001vu14bib138ny` (100 g) |
| 51 | account-data | `cmw52au4s0000vunkf5g06m16` | `acct-shared-1793974840513` |  | Shared food 1793974840513 | 2026-11-06T14:20:40.588Z | `cmw52au4s0001vunkunmq9vax` (100 g) |
| 52 | account-data | `cmw52baua0000vug477s5p9ff` | `acct-shared-1793974862163` |  | Shared food 1793974862163 | 2026-11-06T14:21:02.242Z | `cmw52baua0001vug4dyi969tg` (100 g) |
| 53 | account-data | `cmw52bu3k0000vud04f084rw4` | `acct-shared-1793974887125` |  | Shared food 1793974887125 | 2026-11-06T14:21:27.200Z | `cmw52bu3k0001vud0z3qv99w0` (100 g) |
| 54 | account-data | `cmw52cg0x0000vui0nxkfa9xg` | `acct-shared-1793974915539` |  | Shared food 1793974915539 | 2026-11-06T14:21:55.617Z | `cmw52cg0x0001vui0dujgwdcd` (100 g) |
| 55 | account-data | `cmw52d1t50000vu00sy5fapoz` | `acct-shared-1793974943771` |  | Shared food 1793974943771 | 2026-11-06T14:22:23.849Z | `cmw52d1t50001vu009yy5f5f4` (100 g) |
| 56 | account-data | `cmw52fm650000vubsyf35wz7h` | `acct-shared-1793975063364` |  | Shared food 1793975063364 | 2026-11-06T14:24:23.549Z | `cmw52fm650001vubsalqk5o50` (100 g) |
| 57 | account-data | `cmw52ngtn0000vuf8qo75o795` | `acct-shared-1793975429786` |  | Shared food 1793975429786 | 2026-11-06T14:30:29.868Z | `cmw52ngtn0001vuf8htg9kih2` (100 g) |
| 58 | account-data | `cmw52o4d50000vu141088n11w` | `acct-shared-1793975460301` |  | Shared food 1793975460301 | 2026-11-06T14:31:00.378Z | `cmw52o4d50001vu14veewsv9t` (100 g) |
| 59 | provider-malformed | `cmw542t0a0005vupshi625dzx` | `7793977793850` | `7793977793850` | Generated 7793977793850 | 2026-11-06T15:10:25.114Z | `cmw542t0b0007vupshjg7tm1y` (100 g) |
| 60 | account-data | `cmw546u580000vutwum0tq18x` | `acct-shared-1793978013134` |  | Shared food 1793978013134 | 2026-11-06T15:13:33.212Z | `cmw546u580001vutwubw4sn5f` (100 g) |
| 61 | provider-malformed | `cmw5dar3o0005vuggg9t9tl9b` | `7793993280424` | `7793993280424` | Generated 7793993280424 | 2026-11-06T19:28:32.437Z | `cmw5dar3q0007vugg2kt10eqt` (100 g) |
| 62 | account-data | `cmw5daty90000vuyg0m9nz5c7` | `acct-shared-1793993316050` |  | Shared food 1793993316050 | 2026-11-06T19:28:36.129Z | `cmw5daty90001vuyggsd4qigt` (100 g) |
| 63 | account-data | `cmw5dp5wk0000vuwcc0nq69ne` | `acct-shared-1793993984726` |  | Shared food 1793993984726 | 2026-11-06T19:39:44.804Z | `cmw5dp5wk0001vuwcxczwvv7q` (100 g) |
| 64 | account-data | `cmw5dwq030000vuushn973698` | `acct-shared-1793994337364` |  | Shared food 1793994337364 | 2026-11-06T19:45:37.443Z | `cmw5dwq030001vuusqus9vrun` (100 g) |
| 65 | account-data | `cmw5ee33c0000vuu82up8pt98` | `acct-shared-1793995147483` |  | Shared food 1793995147483 | 2026-11-06T19:59:07.561Z | `cmw5ee33d0001vuu88mobzzit` (100 g) |
| 66 | provider-malformed | `cmw5efix60005vuisn6rcktbd` | `7793995182788` | `7793995182788` | Generated 7793995182788 | 2026-11-06T20:00:14.731Z | `cmw5efix80007vuisiwckezvk` (100 g) |
| 67 | account-data | `cmw5f6ksi0000vu2cq5fu3m5s` | `acct-shared-1793996476785` |  | Shared food 1793996476785 | 2026-11-06T20:21:16.866Z | `cmw5f6ksi0001vu2ckmmtm903` (100 g) |
| 68 | account-data | `cmw5fh47b0000vug8md9o04gs` | `acct-shared-1793996968507` |  | Shared food 1793996968507 | 2026-11-06T20:29:28.584Z | `cmw5fh47b0001vug88hp15jbq` (100 g) |
| 69 | provider-malformed | `cmw5fijys0005vub8yga7tjyr` | `7793997003744` | `7793997003744` | Generated 7793997003744 | 2026-11-06T20:30:35.669Z | `cmw5fijyu0007vub8by1zh2mj` (100 g) |
| 70 | account-data | `cmw5k3bex0000vuc0rzgsd0aw` | `acct-shared-1794004722749` |  | Shared food 1794004722749 | 2026-11-06T22:38:42.826Z | `cmw5k3bex0001vuc0iyblz98a` (100 g) |
| 71 | provider-malformed | `cmw5k4tmm0005vuyos55ompfj` | `7794004761170` | `7794004761170` | Generated 7794004761170 | 2026-11-06T22:39:53.086Z | `cmw5k4tmn0007vuyo533h2hlj` (100 g) |
| 72 | account-data | `cmw5mb3li0000vu3s0nmitmu5` | `acct-shared-1794008444983` |  | Shared food 1794008444983 | 2026-11-06T23:40:45.174Z | `cmw5mb3li0001vu3s9wt7icwh` (100 g) |
| 73 | provider-malformed | `cmw5mcm530005vu1ktj2fqsj2` | `7794008483921` | `7794008483921` | Generated 7794008483921 | 2026-11-06T23:41:55.863Z | `cmw5mcm550007vu1kbotngr31` (100 g) |
| 74 | account-data | `cmw5o142x0000vup8thr01k9r` | `acct-shared-1794011338397` |  | Shared food 1794011338397 | 2026-11-07T00:28:58.474Z | `cmw5o142x0001vup8jt6rgifs` (100 g) |
| 75 | provider-malformed | `cmw5o2mo10005vu2syhy2c1pm` | `7794011377309` | `7794011377309` | Generated 7794011377309 | 2026-11-07T00:30:09.217Z | `cmw5o2mo20007vu2s6beas7ik` (100 g) |
| 76 | account-data | `cmw5szcxz0000vudgljbqa2lv` | `acct-shared-1794019654651` |  | Shared food 1794019654651 | 2026-11-07T02:47:34.728Z | `cmw5szcxz0001vudgq997xc22` (100 g) |
| 77 | account-data | `cmw5vzta20000vuagw5hv5eu1` | `acct-shared-1794024714650` |  | Shared food 1794024714650 | 2026-11-07T04:11:54.746Z | `cmw5vzta20001vuagjyfkruwo` (100 g) |
| 78 | account-data | `cmw5xwppj0000vuzs3e3raol1` | `acct-shared-1794027929279` |  | Shared food 1794027929279 | 2026-11-07T05:05:29.384Z | `cmw5xwppj0001vuzsi1gwhgcl` (100 g) |
| 79 | provider-malformed | `cmw5y450h0005vutcoki80btg` | `7794028243638` | `7794028243638` | Generated 7794028243638 | 2026-11-07T05:11:15.809Z | `cmw5y450k0007vutcm0wmb546` (100 g) |
| 80 | account-data | `cmw5y8lgy0000vuuoihy7gyo0` | `acct-shared-1794028483660` |  | Shared food 1794028483660 | 2026-11-07T05:14:43.762Z | `cmw5y8lgy0001vuuo3sc9ny2s` (100 g) |
| 81 | account-data | `cmw8sjiyj0000vufs7i8vs5pk` | `acct-shared-1794200314326` |  | Shared food 1794200314326 | 2026-11-09T04:58:34.556Z | `cmw8sjiyk0001vufs97eo7t6t` (100 g) |
| 82 | provider-malformed | `cmwjgihrf0005vub4w3fbllcj` | `7748452068478` | `7748452068478` | Generated 7748452068478 | 2026-11-16T16:07:18.892Z | `cmwjgihrj0007vub4p3ekfa0n` (100 g) |
| 83 | account-data | `cmwjgodau0000vutw0pdz1ubj` | `acct-shared-1794845512969` |  | Shared food 1794845512969 | 2026-11-16T16:11:53.046Z | `cmwjgodau0001vutw6d2k90j7` (100 g) |
| 84 | account-data | `cmwji89dp0000vun0hi4riaqw` | `acct-shared-1794848120625` |  | Shared food 1794848120625 | 2026-11-16T16:55:20.702Z | `cmwji89dp0001vun0jklu2z1e` (100 g) |
| 85 | provider-malformed | `cmwjinda70005vuc4b4v26ld2` | `7748487934854` | `7748487934854` | Generated 7748487934854 | 2026-11-16T17:07:05.599Z | `cmwjindag0007vuc4afgjxv2m` (100 g) |
| 86 | account-data | `cmwjis6vb0000vu2wsw9tkdn1` | `acct-shared-1794849050384` |  | Shared food 1794849050384 | 2026-11-16T17:10:50.567Z | `cmwjis6vb0001vu2wtiqppmh9` (100 g) |
| 87 | provider-malformed | `cmwjjx46i0005vukco1ayxowr` | `7748509279840` | `7748509279840` | Generated 7748509279840 | 2026-11-16T17:42:39.978Z | `cmwjjx46n0007vukctu555oyu` (100 g) |
| 88 | account-data | `cmwjk0zr50000vu7wko0ki1vk` | `acct-shared-1794851140676` |  | Shared food 1794851140676 | 2026-11-16T17:45:40.865Z | `cmwjk0zr50001vu7wy4mhjxh2` (100 g) |
| 89 | provider-malformed | `cmwjm5zwy0005vu9wrk5di9dr` | `7748547016674` | `7748547016674` | Generated 7748547016674 | 2026-11-16T18:45:33.587Z | `cmwjm5zx00007vu9wsmx2x0m6` (100 g) |
| 90 | account-data | `cmwjmagbl0000vubs6222cwci` | `acct-shared-1794854941397` |  | Shared food 1794854941397 | 2026-11-16T18:49:01.474Z | `cmwjmagbl0001vubs07kr5d88` (100 g) |
| 91 | account-data | `cmwjotk8n0000vu2c4l2zidjx` | `acct-shared-1794859192170` |  | Shared food 1794859192170 | 2026-11-16T19:59:52.247Z | `cmwjotk8n0001vu2c292ycokv` (100 g) |
| 92 | provider-malformed | `cmwjv86aw0005vuf49we9j33q` | `7748699195494` | `7748699195494` | Generated 7748699195494 | 2026-11-16T22:59:11.720Z | `cmwjv86ay0007vuf4rufvkwbd` (100 g) |
| 93 | provider-malformed | `cmwjvoc190005vug0e1mscu97` | `7748706734401` | `7748706734401` | Generated 7748706734401 | 2026-11-16T23:11:45.645Z | `cmwjvoc1c0007vug0sbr2kgni` (100 g) |
| 94 | provider-malformed | `cmxqc3ebe0005vuz045jtzf4u` | `7774378291348` | `7774378291348` | Generated 7774378291348 | 2026-12-16T16:17:41.691Z | `cmxqc3ebh0007vuz0mrt9qz26` (100 g) |
| 95 | account-data | `cmxqc91dn0000vu8sv3zjusgx` | `acct-shared-1797438124710` |  | Shared food 1797438124710 | 2026-12-16T16:22:04.859Z | `cmxqc91dn0001vu8sbp81urou` (100 g) |
| 96 | provider-malformed | `cmxqebshq0005vuskbevylk8l` | `7774415800090` | `7774415800090` | Generated 7774415800090 | 2026-12-16T17:20:12.542Z | `cmxqebshs0007vuskyvgtb0um` (100 g) |
| 97 | account-data | `cmxqeh2720000vutsnapvgg06` | `acct-shared-1797441858237` |  | Shared food 1797441858237 | 2026-12-16T17:24:18.399Z | `cmxqeh2720001vutsc6abdrjx` (100 g) |
| 98 | provider-malformed | `cmxqkn9250005vu8o3cxs03z6` | `7774521924390` | `7774521924390` | Generated 7774521924390 | 2026-12-16T20:17:04.925Z | `cmxqkn9260007vu8ofle26bpi` (100 g) |
| 99 | account-data | `cmxqksvlb0000vuhkv2pjbekw` | `acct-shared-1797452487132` |  | Shared food 1797452487132 | 2026-12-16T20:21:27.408Z | `cmxqksvlc0001vuhkfxrzcuu3` (100 g) |
| 100 | account-data | `cmxry4v4p0000vue81a1bavoe` | `acct-shared-1797535347613` |  | Shared food 1797535347613 | 2026-12-17T19:22:27.865Z | `cmxry4v4p0001vue8a2lhnxkn` (100 g) |
| 101 | provider-malformed | `cmxs1tso60005vukojh9hpak2` | `7775415173603` | `7775415173603` | Generated 7775415173603 | 2026-12-17T21:05:49.926Z | `cmxs1tso90007vukonkzqkhul` (100 g) |
| 102 | account-data | `cmxs1zf6v0000vuw0ddom2tg9` | `acct-shared-1797541812251` |  | Shared food 1797541812251 | 2026-12-17T21:10:12.391Z | `cmxs1zf6v0001vuw0gozdn80v` (100 g) |
| 103 | provider-malformed | `cmxs3n0ax0005vufsr44l1baw` | `7775445599442` | `7775445599442` | Generated 7775445599442 | 2026-12-17T21:56:32.458Z | `cmxs3n0b00007vufswg4gwsg2` (100 g) |
| 104 | account-data | `cmxs3sou50000vuh43y3iyct1` | `acct-shared-1797544857384` |  | Shared food 1797544857384 | 2026-12-17T22:00:57.533Z | `cmxs3sou50001vuh478cna3sq` (100 g) |
| 105 | provider-malformed | `cmxt25pdu0005vujc2d8gilt7` | `7776025392453` | `7776025392453` | Generated 7776025392453 | 2026-12-18T14:02:51.715Z | `cmxt25pdw0007vujc3dpcjqiv` (100 g) |
| 106 | account-data | `cmxt2b0mx0000vukoqu0lv9qd` | `acct-shared-1797602819420` |  | Shared food 1797602819420 | 2026-12-18T14:06:59.577Z | `cmxt2b0mx0001vukod42wivgw` (100 g) |
| 107 | provider-malformed | `cmxtborid0005vu8ca7gmduy7` | `7776185454619` | `7776185454619` | Generated 7776185454619 | 2026-12-18T18:29:37.478Z | `cmxtborif0007vu8cf9rr2h2d` (100 g) |
| 108 | account-data | `cmxtbtic80000vud0m6xnhmnc` | `acct-shared-1797618798770` |  | Shared food 1797618798770 | 2026-12-18T18:33:18.872Z | `cmxtbtic80001vud0elx2z5qn` (100 g) |

## Proposed removal, for approval only (not run)

Inside one transaction, the exact ids above, refused unless the counts match this report:

```sql
BEGIN;
-- expect 108 rows; FoodServing follows by ON DELETE CASCADE (expect 108); no FoodEntry points at them
DELETE FROM "Food" WHERE "userId" IS NULL AND id IN (<the 108 ids above>);
-- check: Food, FoodServing and FoodEntry counts equal the 'After' column; otherwise ROLLBACK
COMMIT;
```
