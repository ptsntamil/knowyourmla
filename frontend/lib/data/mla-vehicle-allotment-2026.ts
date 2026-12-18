/**
 * MLA government vehicle allotment list (2026).
 *
 * Source: Annexure to Tamil Nadu Legislative Assembly Secretariat Order
 * "சட்டமன்றப் பேரவைச் (அநபி.5) செயலக ஆணை (நிலை) எண்: 153, நாள் 8.10.2026"
 * — the list of MLAs who expressed interest in receiving a government vehicle.
 * Original scans: assets/vehicle_2026/mla_vehicle*.jpeg (annexure pages 6–13; page 11 is mla_vehicle_8.jpeg)
 * and assets/vehicle_2026/gudeline_1.jpeg, guideline_2.jpeg, guideline_3.jpeg (order pages 2–4).
 *
 * Transcribed manually from the Tamil scan. Names are kept exactly as printed
 * (Tamil); English MLA names, slugs and affidavit vehicles are resolved at
 * runtime from the DB by AC number.
 *
 * KNOWN GAPS / ANOMALIES (verify before treating this list as complete):
 *  - Serial 102 prints "மானாமதுரை (தனி) – 157"; Manamadurai is AC 187 (157 is Bhuvanagiri, serial 93). Mapped to 187.
 *  - Serials 75–79 sit under a header misprinted as the AIADMK party name; the
 *    constituencies (Mettupalayam, Sulur, Kavundampalayam, Thondamuthur, Singanallur)
 *    are in Coimbatore district.
 *  - Serials 38 (CPI, Thalli) and 97 (CPI, Thiruthuraipoondi) – CPI says its MLAs wrote to the Assembly Secretariat
 *    declining the vehicle; party calls the listing an administrative error.
 */

export type AllotmentParty = 'TVK' | 'AIADMK' | 'INC' | 'PMK' | 'IUML' | 'CPI' | 'VCK' | 'AMMK';

export type AllotmentStatus = 'expressed-interest' | 'declined-after-listing';

export interface VehicleAllotmentEntry {
  serial: number;
  /** MLA name exactly as printed in the GO annexure (Tamil). */
  nameInGo: string;
  party: AllotmentParty;
  /** Assembly constituency number (used to join with DB records). */
  acNo: number;
  /** District heading under which the entry appears in the GO. */
  district: string;
  status: AllotmentStatus;
  note?: string;
}

export const ALLOTMENT_GO = {
  orderNo: '153',
  orderDate: '8 October 2026',
  orderTitleTamil: 'சட்டமன்றப் பேரவைச் (அநபி.5) செயலக ஆணை (நிலை) எண்: 153, நாள் 8.10.2026',
  issuedBy: 'Tamil Nadu Legislative Assembly Secretariat, Chennai-600 009',
  totalVehicles: 123,
  vehicleModel: 'Mahindra Scorpio New Classic S5',
  perVehicleCost: '₹13,21,643',
  sanctionedTotal: '₹16,25,62,089',
  sanctionedTotalShort: '₹16.26 crore',
  procurement: 'Government e-Marketplace (GeM) portal rate',
  legalBasis: 'Amendments to Sections 7, 12 and 13 of the Tamil Nadu Payment of Salaries Act, 1951, published in the Tamil Nadu Government Gazette Extraordinary dated 15.09.2026',
  accountHead: '4070 00 001 CC 421 01',
  distributionDate: '17 December 2026',
  firstPhaseCount: 75,
  missingSerials: [] as number[],
};

const d = (district: string, rows: [number, string, AllotmentParty, number, Partial<VehicleAllotmentEntry>?][]) =>
  rows.map(([serial, nameInGo, party, acNo, extra]) => ({
    serial,
    nameInGo,
    party,
    acNo,
    district,
    status: 'expressed-interest' as AllotmentStatus,
    ...extra,
  }));

export const VEHICLE_ALLOTMENT_2026: VehicleAllotmentEntry[] = [
  ...d('Tiruvallur', [
    [1, 'S. விஜயகுமார்', 'TVK', 1],
    [2, 'டாக்டர் எம்.எஸ். ரவி', 'TVK', 2],
    [3, 'கோ. அரி', 'AIADMK', 3],
    [4, 'டாக்டர் தி. அருண் குமார்', 'TVK', 4],
    [5, 'R. பிரகாசம்', 'TVK', 5],
    [6, 'ரா. ரமேஷ் குமார்', 'TVK', 6],
  ]),
  ...d('Chennai', [
    [7, 'P. ரேவந்த் சரண்', 'TVK', 7],
    [8, 'க. பாலமுருகன்', 'TVK', 8],
    [9, 'மெ.லோ. விஜய் பிரபு', 'TVK', 9],
    [10, 'ந. செந்தில் குமார்', 'TVK', 10],
    [11, 'வி.எஸ். பாபு', 'TVK', 13],
    [12, 'திருமதி மோ.ரா. பல்லவி', 'TVK', 15],
    [13, 'க.வி. விஜய்தாமு', 'TVK', 17],
    [14, 'வே.கி. ராம்குமார்', 'TVK', 21],
    [15, 'ம. அருள் பிரகாசம்', 'TVK', 23],
    [16, 'ஈசிஆர். பி. சரவணன்', 'TVK', 27],
    [17, 'ம. ஹரிஷ்', 'TVK', 28],
  ]),
  ...d('Chengalpattu', [
    [18, 'திருமதி ஜெ. காமாட்சி', 'TVK', 30],
    [19, 'சௌ. தியாகராஜன்', 'TVK', 32],
    [20, 'பா. விஜயராஜ்', 'TVK', 33],
    [21, 'எ. ராஜசேகர்', 'AIADMK', 34],
  ]),
  ...d('Kancheepuram', [[22, 'ஜா. முனிரத்தினம்', 'TVK', 36]]),
  ...d('Ranipet', [
    [23, 'டாக்டர் க. கபில்', 'TVK', 39],
    [24, 'திருமதி தாஹிரா', 'TVK', 41],
    [25, 'எஸ்.எம். சுகுமார்', 'AIADMK', 42],
  ]),
  ...d('Vellore', [
    [26, 'டாக்டர் M. சுதாகர்', 'TVK', 40],
    [27, 'மு.ம. வினோத் கண்ணன்', 'TVK', 43],
    [28, 'த. வேலழகன்', 'AIADMK', 44],
    [29, 'ஏ. தென்றல் குமார்', 'TVK', 45],
    [30, 'திருமதி க. சிந்து', 'TVK', 46],
  ]),
  ...d('Tirupathur', [
    [31, 'SSB. சையது பாரூக் பாஷா', 'IUML', 47],
    [32, 'கே.சி. வீரமணி', 'AIADMK', 49],
    [33, 'டாக்டர் நா. திருப்பதி', 'TVK', 50],
  ]),
  ...d('Krishnagiri', [
    [34, 'டாக்டர் ந. இளையராஜா', 'TVK', 51],
    [35, 'E.C. கோவிந்தராசன்', 'AIADMK', 52],
    [36, 'பா. முகுந்தன்', 'TVK', 53],
    [37, 'பா. பாலகிருஷ்ணா ரெட்டி', 'AIADMK', 55],
    [38, 'ட்டி. இராமச்சந்திரன்', 'CPI', 56, {
      status: 'declined-after-listing',
      note: 'CPI says this MLA wrote to the Assembly Secretariat declining the vehicle; the party calls the listing an administrative error.',
    }],
  ]),
  ...d('Dharmapuri', [
    [39, 'கே.பி. அன்பழகன்', 'AIADMK', 57],
    [40, 'செ. கஜேந்திரன்', 'TVK', 58],
    [41, 'திருமதி மரகதம் வெற்றிவேல்', 'AIADMK', 60],
    [42, 'வே. சம்பத்குமார்', 'AIADMK', 61],
  ]),
  ...d('Tiruvannamalai', [
    [43, 'சா. வேலு', 'AIADMK', 62],
    [44, 'எஸ். இராமச்சந்திரன்', 'AIADMK', 64],
    [45, 'அக்ரி எஸ்.எஸ். கிருஷ்ணமூர்த்தி', 'AIADMK', 65],
    [46, 'ர. அபிஷேக்', 'TVK', 66],
    [47, 'திருமதி ல. ஜெயசுதா லட்சுமிகாந்தன்', 'AIADMK', 67],
    [48, 'முக்கூர் N. சுப்பிரமணியன்', 'AIADMK', 68],
  ]),
  ...d('Villupuram', [
    [49, 'சி.வி. சண்முகம்', 'AIADMK', 71],
    [50, 'ச. சிவகுமார்', 'PMK', 75],
    [51, 'சு. பழனிசாமி', 'AIADMK', 76],
  ]),
  ...d('Kallakurichi', [
    [52, 'இரா. ராகேஷ்', 'AIADMK', 79],
    [53, 'சி. அருள்விக்னேஷ்', 'TVK', 80],
  ]),
  ...d('Salem', [
    [54, 'அ. நல்லதம்பி', 'AIADMK', 81],
    [55, 'A.P. ஜெயசங்கரன்', 'AIADMK', 82],
    [56, 'திருமதி ப. உஷாராணி', 'AIADMK', 83],
    [57, 'ரா. மணி', 'AIADMK', 84],
    [58, 'கோ. வெங்கடாஜலன்', 'AIADMK', 85],
    [59, 'ச. வெற்றிவேல்', 'AIADMK', 87],
    [60, 'சோ. லட்சுமணன்', 'TVK', 88],
    [61, 'கா. சிவகுமார்', 'TVK', 89],
    [62, 'மே.ச. பழனிவேல்', 'TVK', 91],
  ]),
  ...d('Namakkal', [
    [63, 'பொ. சந்திரசேகர்', 'TVK', 93],
    [64, 'கா.சே. திலீப்', 'TVK', 94],
    [65, 'S. சேகர்', 'AIADMK', 95],
  ]),
  ...d('Erode', [
    [66, 'கா.க. ஆனந்த் மோகன்', 'TVK', 99],
    [67, 'D. சண்முகன்', 'TVK', 100],
    [68, 'K.C. கருப்பணன்', 'AIADMK', 104],
    [69, 'P. ஹரிபாஸ்கர்', 'AIADMK', 105],
    [70, 'திருமதி வி.பி. தமிழ்ச்செல்வி', 'TVK', 107],
  ]),
  ...d('Tiruppur', [
    [71, 'NSN. நடராஜ்', 'AIADMK', 102],
    [72, 'திருமதி வா. சத்தியபாமா', 'TVK', 113],
    [73, 'S. பால முருகன்', 'TVK', 114],
    [74, 'K. ராம்குமார்', 'TVK', 115],
  ]),
  ...d('Coimbatore', [
    [75, 'சுனில் ஆனந்த்', 'TVK', 111],
    [76, 'NM. சுகுமார்', 'TVK', 116],
    [77, 'திருமதி கனிமொழி சந்தோஷ்', 'TVK', 117],
    [78, 'எஸ்.பி. வேலுமணி', 'AIADMK', 119],
    [79, 'K.S. ஸ்ரீ கிரி பிரசாத்', 'TVK', 121],
  ]),
  ...d('Dindigul', [
    [80, 'கு. ரவி மனோகரன்', 'AIADMK', 127],
    [81, 'ரா. அய்யனார்', 'TVK', 130],
    [82, 'நத்தம் இரா. விசுவநாதன்', 'AIADMK', 131],
  ]),
  ...d('Karur', [[83, 'திருமதி ம. சத்யா', 'TVK', 136]]),
  ...d('Tiruchirappalli', [
    [84, 'ரா. கதிரவன்', 'TVK', 138],
    [85, 'விஜயகுமார் (எ) நவல்பட்டு எஸ். விஜி', 'TVK', 142],
    [86, 'திருமதி லீமாரோஸ் மார்டின்', 'AIADMK', 143],
    [87, 'மு. விக்னேஷ்', 'TVK', 145],
  ]),
  ...d('Perambalur', [[88, 'கி.சிவக்குமார்', 'TVK', 147]]),
  ...d('Ariyalur', [
    [89, 'சு. ராஜேந்திரன்', 'AIADMK', 149],
    [90, 'க. வைத்திலிங்கம்', 'PMK', 150],
  ]),
  ...d('Cuddalore', [
    [91, 'இரா. இராஜேந்திரன்', 'AIADMK', 153],
    [92, 'க. மோகன்', 'AIADMK', 154],
    [93, 'ஆ. அருண்மொழிதேவன்', 'AIADMK', 157],
    [94, 'லெ.இ. ஜோதிமணி', 'VCK', 159],
  ]),
  ...d('Mayiladuthurai', [[95, 'Y.N. ஜமால் முகம்மது யூனூஸ்', 'INC', 161]]),
  ...d('Nagapattinam', [[96, 'ஓ.எஸ். மணியன்', 'AIADMK', 165]]),
  ...d('Tiruvarur', [
    [97, 'க. மாரிமுத்து', 'CPI', 166, {
      status: 'declined-after-listing',
      note: 'CPI says its MLAs wrote to the Assembly Secretariat declining the vehicle; the party calls the listing an administrative error.',
    }],
    [98, 'எஸ். காமராஜ்', 'AMMK', 167],
    [99, 'ஆர். காமராஜ்', 'AIADMK', 169],
  ]),
  ...d('Thanjavur', [[100, 'ரா. விஜய்சரவணன்', 'TVK', 174]]),
  ...d('Pudukkottai', [[101, 'ந. சுப்ரமணியன்', 'TVK', 178]]),
  ...d('Sivaganga', [
    [102, 'து. இளங்கோவன்', 'TVK', 187, { note: 'GO prints the constituency number as 157; Manamadurai is AC 187.' }],
    [103, 'இரா. சீனிவாச சேதுபதி', 'TVK', 185],
    [104, 'திருமதி அ. குழந்தைராணி நாச்சியார்', 'TVK', 186],
  ]),
  ...d('Madurai', [
    [105, 'சோ. கார்த்திகேயன்', 'TVK', 189],
    [106, 'மு.வீ. கருப்பையா', 'TVK', 190],
    [107, 'அ. கல்லாணை', 'TVK', 191],
    [108, 'M.M. கோபிசன்', 'TVK', 192],
    [109, 'மதார் பதூருதீன்', 'TVK', 193],
    [110, 'S.R. தங்கப்பாண்டி', 'TVK', 194],
    [111, 'ம. விஜய்', 'TVK', 197],
  ]),
  ...d('Theni', [
    [112, 'க. சபரி ஐங்கரன்', 'TVK', 199],
    [113, 'பிஎல்ஏ. ஜெகநாத் மிஸ்ரா', 'TVK', 201],
  ]),
  ...d('Virudhunagar', [
    [114, 'அ. கார்த்திக்', 'TVK', 203],
    [115, 'பி. செல்வம்', 'TVK', 206],
  ]),
  ...d('Thoothukudi', [[116, 'கு. சரவணன்', 'TVK', 216]]),
  ...d('Tenkasi', [[117, 'டாக்டர் ஜெ. திலிபன் ஜெய்சங்கர்', 'AIADMK', 219]]),
  ...d('Tirunelveli', [
    [118, 'ஆர்.எஸ். முருகன்', 'TVK', 224],
    [119, 'ரெட்டியார்பட்டி வெ. நாராயணன்', 'TVK', 227],
    [120, 'டாக்டர் சதீஸ் கிறிஸ்டோபர்', 'TVK', 228],
  ]),
  ...d('Kanniyakumari', [
    [121, 'ந. தளவாய் சுந்தரம்', 'AIADMK', 229],
    [122, 'முனைவர் (திருமதி) தாரகை கத்பட்', 'INC', 231],
    [123, 'தா.த. பிரவீன்', 'INC', 233],
  ]),
];

/**
 * Guidelines in para 5 of Assembly Secretariat Order No. 153 (order pages 2–4), in the
 * order's own sequence (அ to ஔ). English summary of the Tamil text.
 * All MLAs and District Collectors are asked to follow them without any change.
 */
export const VEHICLE_USAGE_GUIDELINES: { clause: string; title: string; detail: string }[] = [
  { clause: 'அ', title: 'Bought in the Assembly’s name, issued by the Collector', detail: 'All the new vehicles are purchased in the name of the Secretary, Legislative Assembly Secretariat, and handed over to each member by the District Collector of the district their constituency falls in, under the amended Tamil Nadu Legislative Assembly Travelling Allowance Rules, 1955.' },
  { clause: 'ஆ', title: 'Constituency use only', detail: 'Members must use the vehicle only for constituency purposes. When not in use, it must be parked at the constituency office.' },
  { clause: 'இ', title: 'Running costs from the vehicle allowance', detail: 'Driver salary, fuel, maintenance and repairs must be paid from the monthly vehicle allowance given to the member.' },
  { clause: 'ஈ', title: 'When the car must be returned', detail: 'On completion of term, resignation, accident, death, disqualification, or if the member no longer wishes to use it, the vehicle must be handed over to the District Collector and the Secretary, Legislative Assembly Secretariat informed immediately.' },
  { clause: 'உ', title: 'One car per constituency every five years', detail: 'A vehicle is given to a constituency only once in five years. A member elected in between (for example in a bye-election) must use the same vehicle until the five years are complete.' },
  { clause: 'ஊ', title: 'Replacement after an accident', detail: 'If a vehicle is damaged in an accident within the five years and can no longer be used, the District Collector must send a proposal for a new vehicle to the Secretariat, on the advice of the Director, Motor Vehicles Maintenance Department.' },
  { clause: 'எ', title: 'Accident cases handled by the Collector', detail: 'All accident-related cases and appeals are handled under the District Collector’s control. If a court awards compensation, the Collector must send the proposal to the Secretary, Legislative Assembly Secretariat.' },
  { clause: 'ஏ', title: 'After five years: common pool', detail: 'When a vehicle completes five years it is handed over to the District Collector and used in the Common Pool.' },
  { clause: 'ஐ', title: 'Retirement from the pool', detail: 'A pool vehicle that is unfit for road use or has completed 15 years is handed over to the Motor Vehicles Maintenance Department, on the Director’s advice.' },
  { clause: 'ஒ', title: 'Government “G” registration', detail: 'All Regional Transport Officers must register these vehicles with a Government registration number (G Number), following the procedure for government vehicles.' },
  { clause: 'ஓ', title: 'Condemnation rules', detail: 'Vehicles must be condemned according to G.O. (Ms.) No. 2275, Home (Transport) Department, dated 10.10.1990 and G.O. (Ms.) No. 529, Home (Transport-4) Department, dated 24.11.2021.' },
  { clause: 'ஔ', title: 'Early condemnation needs a proposal', detail: 'If a vehicle has to be condemned before it is due, the District Collector must send a proposal to the Secretariat.' },
];
