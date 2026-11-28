// Mission: Night Train to Bayonne. One character per tile (see mission1.js for the common legend).
// Train tiles: Z locomotive  W carriage wall  _ floor  b bench  t dining table  L running board (outside, slow)
//              o outside the train (scrolling countryside)  = vestibule   C civilian  K Feldgendarm (checks papers)
export const MISSION_TRAIN = {
  id: 'm-train',
  title: 'Night Train to Bayonne',
  place: 'Paris–Bayonne express — November 1943',
  brief: "Comet Line couriers took evaders south on the night express with forged papers. Keep your cover, keep the airmen close when the Feldgendarm checks papers, and get them to the helpers in the baggage car.",
  theme: 'train',
  night: true,
  train: true,
  disguise: true,
  extract: 'hide',
  extractGround: 'floor',
  spawnGround: '_',
  fires: [[9.5, 7.2, 2.6]],
  wind: 9,
  zoom: 0.82,
  lights: [[22.5, 7.5], [30.5, 7.5], [42.5, 7.5], [50.5, 7.5], [62.5, 7.5], [70.5, 7.5], [82.5, 7.5], [90.5, 7.5], [102.5, 7.5], [110.5, 7.5]],
  mustSave: 2,
  escort: 'follow',   // the airmen must stay with you through the paper checks
  briefing: {
    from: 'MI9 / MIS-X — ESCAPE & EVASION — LONDON',
    op: 'OPERATION SLEEPER',
    date: 'NOVEMBER 1943',
    where: 'PARIS–BAYONNE NIGHT EXPRESS',
    label: 'NIGHT EXPRESS',
    marker: [-0.9, 44.3],
    route: [[2.35, 48.86], [0.69, 47.39], [-0.58, 44.84], [-1.47, 43.49]],
    lines: [
      'SITUATION: YOUR AIRMEN RIDE SOUTH IN BORROWED SUITS WITH FORGED IDENTITY CARDS. COMET COURIERS MADE THIS RUN AGAIN AND AGAIN.',
      'COVER: YOU ARE IN PLAIN CLOTHES. DO NOT RUN. DO NOT DRAW A WEAPON WHERE A GUARD CAN SEE. LOUD SHOTS END THE MASQUERADE.',
      'CONTROLS: A FELDGENDARM IS CHECKING PAPERS CAR BY CAR. SHOW YOURS WHEN ASKED. THE AIRMEN SPEAK NO FRENCH — STAY CLOSE AND ANSWER FOR THEM.',
      'EXIT: HELPERS WAIT IN THE BAGGAGE CAR BEHIND THE ENGINE. THE RUNNING BOARDS OUTSIDE SKIP THE CARS — GET BACK IN BEFORE A TUNNEL.',
    ],
    objectives: ['Get the airmen to the baggage car', 'At least two must make it'],
  },
  bonus: [
    { id: 'cover', text: 'Never blow your cover' },
    { id: 'td2', text: 'Two silent takedowns' },
    { id: 'all', text: 'Bring all three home' },
  ],
  map: [
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo',
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo',
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo',
    'oooooooooooooooooLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLooo',
    'oooZZZZZZZZZZZZZZWWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWWooo',
    'oooZZZZZZZZZZZZZZWXXXX__cc____cc__W==W_b__bb_Cbb_CbbC_W==W__tt__Ctt_CCtt__W==W_b__bb__bb_CbbC_W==W_b__bb_Cbb__bbC_Wooo',
    'oooZZZZZZZZZZZZZZ_XXXX_____E_______==___E___U__________=h______E___________=a__________________=g______________F___ooo',
    'oooZZZZZZZZZZZZZZ_XXXX_____________==_____V____________==_________V________==__K_______________==_____________P_F__ooo',
    'oooZZZZZZZZZZZZZZ_XXXX_____________=a_________O___E____==_____________U____==________E_________=h____E_________F___ooo',
    'oooZZZZZZZZZZZZZZWXXXX__c_D_cc_c__W==W_b__bb__bb_Cbb__W==W_Ctt__CttCC_tt__W==W_b__bbC_bb_CbbC_W==W_bCCbb_Cbb_Cbb__Wooo',
    'oooZZZZZZZZZZZZZZWWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWW==WWWWWWWWWWWWWWWWWWooo',
    'oooooooooooooooooLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLooo',
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo',
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo',
    'oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo'
  ]
};
