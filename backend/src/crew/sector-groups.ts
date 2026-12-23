// 섹터 지도의 묶음 (docs/crew.md). 공식 업종 코드(한국 DART KSIC, 미국 나스닥 industry)를 직장인이 알아보는 이름으로 묶는다.
// 공식 분류가 엉뚱한 큰 종목(삼성전자 = 통신장비, 넷플릭스 = 비디오 매장)은 손으로 자리를 잡는다.
import type { Market } from './roster.js';

const KR: [RegExp, string][] = [
  [/^(261|2927)/, '반도체'],
  [/^282/, '2차전지'],
  [/^28/, '전력기기'],
  [/^26/, '전자부품·IT기기'],
  [/^(21|701)/, '제약·바이오'],
  [/^27/, '의료기기'],
  [/^(30|45)/, '자동차'],
  [/^311/, '조선'],
  [/^(313|252)/, '방산·항공우주'],
  [/^31/, '자동차'],
  [/^204/, '화장품·생활용품'],
  [/^(19|20)/, '정유·화학'],
  [/^(24|25)/, '철강·금속'],
  [/^5821/, '게임'],
  [/^(58|62)/, '소프트웨어·IT서비스'],
  [/^63/, '인터넷·플랫폼'],
  [/^(59|60|90)/, '엔터·콘텐츠'],
  [/^61/, '통신'],
  [/^65/, '보험'],
  [/^66/, '증권'],
  [/^64/, '은행·금융'],
  [/^(41|42|72)/, '건설'],
  [/^(10|11|12)/, '음식료·담배'],
  [/^(46|47)/, '유통·무역'],
  [/^(49|50|51|52)/, '운송·물류'],
  [/^(35|36)/, '전력·가스'],
  [/^29/, '기계'],
  [/^(55|56|75|91)/, '여행·레저'],
  [/^(13|14|15)/, '패션·섬유'],
  [/^(16|17|22|23)/, '소재'],
];
/** 64992 = 지주회사. 이름에 금융이 있으면 은행 쪽, 아니면 지주회사 */
const KR_BANK = /금융|신한지주|은행|카드|캐피탈/;
const KR_FIX: Record<string, string> = {
  '005930': '반도체', // 삼성전자 (통신장비)
  '402340': '반도체', // SK스퀘어 (지주, 자산 대부분이 SK하이닉스)
  '009540': '조선', // HD한국조선해양 (지주)
  '028260': '지주회사', // 삼성물산 (무역)
  '329180': '조선',
  '012450': '방산·항공우주',
  '064350': '방산·항공우주', // 현대로템 (철도)
  '079550': '방산·항공우주', // LIG
  '272210': '방산·항공우주', // 한화시스템
  '034020': '전력기기', // 두산에너빌리티 (기계)
  '006400': '2차전지',
  '051910': '정유·화학',
  '003670': '2차전지', // 포스코퓨처엠
  '247540': '2차전지', // 에코프로비엠
  '086520': '2차전지', // 에코프로
  '066970': '2차전지', // 엘앤에프
  '352820': '엔터·콘텐츠', // 하이브
  '036930': '반도체', // 주성엔지니어링
  '240810': '반도체', // 원익IPS
  '281820': '반도체', // 케이씨텍
  '029460': '반도체', // 케이씨
  '131290': '반도체', // 티에스이
  '003160': '반도체', // 디아이
  '140860': '반도체', // 파크시스템스
  '064760': '반도체', // 티씨케이
  '074600': '반도체', // 원익QnC
  '357780': '반도체', // 솔브레인
  '005290': '반도체', // 동진쎄미켐
  '014680': '반도체', // 한솔케미칼
  '095340': '반도체', // ISC
  '058470': '반도체', // 리노공업
  '131970': '반도체', // 두산테스나
  '490470': '반도체', // 세미파이브
  '030530': '반도체', // 원익홀딩스
  '036830': '반도체', // 솔브레인홀딩스
  '011790': '반도체', // SKC
  '353200': '전자부품·IT기기', // 대덕전자
  '000880': '지주회사', // 한화
  '000150': '지주회사', // 두산
  '004800': '지주회사', // 효성
  '000210': '지주회사', // DL
  '001040': '지주회사', // CJ
  '443060': '조선', // HD현대마린솔루션
  '097230': '조선', // HJ중공업
  '082740': '조선', // 한화엔진
  '071970': '조선', // HD현대마린엔진
  '103140': '방산·항공우주', // 풍산
  '161390': '자동차', // 한국타이어앤테크놀로지
  '073240': '자동차', // 금호타이어
  '002350': '자동차', // 넥센타이어
  '018880': '자동차', // 한온시스템
  '271940': '자동차', // 일진하이솔루스
  '007340': '자동차', // DN오토모티브
  '377300': '은행·금융', // 카카오페이
  '022100': '소프트웨어·IT서비스', // 포스코DX
  '025770': '소프트웨어·IT서비스', // 한국정보통신
  '030190': '소프트웨어·IT서비스', // NICE평가정보
  '112610': '전력기기', // 씨에스윈드
  '475150': '전력기기', // SK이터닉스
  '100090': '전력기기', // SK오션플랜트
  '052690': '전력기기', // 한전기술
  '051600': '전력기기', // 한전KPS
  '083650': '전력기기', // 비에이치아이
  '060370': '전력기기', // LS마린솔루션
  '000500': '전력기기', // 가온전선
  '001440': '전력기기', // 대한전선
  '103590': '전력기기', // 일진전기
  '006340': '전력기기', // 대원전선
  '020150': '2차전지', // 롯데에너지머티리얼즈
  '078600': '2차전지', // 대주전자재료
  '005070': '2차전지', // 코스모신소재
  '121600': '2차전지', // 나노신소재
  '002380': '정유·화학', // KCC
  '018670': '정유·화학', // SK가스
  '257720': '화장품·생활용품', // 실리콘투
  '021240': '화장품·생활용품', // 코웨이
  '950260': '제약·바이오', // 인제니아테라퓨틱스(Reg.S)
  '950160': '제약·바이오', // 코오롱티슈진
  '328130': '의료기기', // 루닛
  '030000': '엔터·콘텐츠', // 제일기획
  '214320': '엔터·콘텐츠', // 이노션
  '037270': '엔터·콘텐츠', // YG PLUS
  '020120': '엔터·콘텐츠', // 키다리스튜디오
  '010780': '건설', // 아이에스동서
  '300720': '건설', // 한일시멘트
  '008770': '여행·레저', // 호텔신라
  '012750': '기타', // 에스원
  '034950': '기타', // 한국기업평가
};

const US: [RegExp, string][] = [
  [/semiconductor/i, '반도체'],
  [/programming data processing/i, '인터넷·플랫폼'],
  [/software|EDP services|computer peripheral/i, '소프트웨어'],
  [/computer manufacturing|electronic components|electrical products|retail: computer/i, '컴퓨터·전자'],
  [/telecommunications equipment|cable|computer communications|radio and television broadcasting/i, '통신·네트워크'],
  [/pharmaceutical|biological|medicinal|biotechnology: commercial/i, '제약·바이오'],
  [/medical|hospital|electromedical|laboratory|ophthalmic|health/i, '의료기기·병원'],
  [/banks|savings/i, '은행'],
  [/insur/i, '보험'],
  [/investment|finance|brokers/i, '증권·금융'],
  [/real estate|building operators/i, '부동산'],
  [/electric utilities|power generation|natural gas dist|water supply|environmental/i, '전력·가스'],
  [/oil|coal|energy/i, '에너지'],
  [/precious|metal|steel|chemical|mining|containers|paper|plastic|forest|aluminum|agricultural/i, '소재·화학'],
  [/auto|motor vehicles/i, '자동차'],
  [/aerospace|military|ordnance/i, '방산·항공우주'],
  [/railroad|trucking|air freight|marine|transportation/i, '운송·물류'],
  [/beverage|food|packaged|farm|meat|tobacco|cosmetics|drug stores/i, '음식료·생활용품'],
  [/restaurant|hotel|amusement|recreation/i, '여행·외식'],
  [/broadcasting|movies|publishing|video|newspapers/i, '미디어·엔터'],
  [/clothing|apparel|garments|shoe|textile/i, '패션'],
  [/retail|catalog|department/i, '유통·쇼핑'],
  [/homebuilding|building materials|engineering|construction/i, '건설·건자재'],
  [/machinery|industrial|fabrication|electronics/i, '기계·산업재'],
];
const US_FIX: Record<string, string> = {
  V: '증권·금융', MA: '증권·금융', PYPL: '증권·금융', BABA: '유통·쇼핑', AMZN: '유통·쇼핑', CPNG: '유통·쇼핑', PDD: '유통·쇼핑', MELI: '유통·쇼핑', SE: '유통·쇼핑',
  HD: '유통·쇼핑', LOW: '유통·쇼핑', NFLX: '미디어·엔터', DIS: '미디어·엔터', SPOT: '미디어·엔터', TMO: '의료기기·병원', DHR: '의료기기·병원', ISRG: '의료기기·병원', EW: '의료기기·병원',
  UNH: '의료기기·병원', MCK: '의료기기·병원', COR: '의료기기·병원', CAH: '의료기기·병원', ASML: '반도체', LRCX: '반도체', AMAT: '반도체', KLAC: '반도체', TER: '반도체', QCOM: '반도체', SNDK: '반도체',
  GE: '방산·항공우주', GEV: '전력·가스', ETN: '기계·산업재', VRT: '기계·산업재', CAT: '기계·산업재', DE: '기계·산업재', GD: '방산·항공우주', HII: '방산·항공우주', PM: '음식료·생활용품', MO: '음식료·생활용품', BTI: '음식료·생활용품',
  DAL: '여행·외식', UAL: '여행·외식', RCL: '여행·외식', CCL: '여행·외식', VIK: '여행·외식', BKNG: '여행·외식', EXPE: '여행·외식', ABNB: '여행·외식', UBER: '인터넷·플랫폼', SONY: '미디어·엔터', BHP: '소재·화학',
  SPCX: '방산·항공우주', PLTR: '소프트웨어', ACN: '소프트웨어', AMT: '부동산', WM: '전력·가스', RSG: '전력·가스', CVS: '의료기기·병원', PG: '음식료·생활용품', MMM: '기계·산업재', 'BRK/B': '증권·금융',
  DASH: '인터넷·플랫폼', EBAY: '유통·쇼핑', JD: '유통·쇼핑', TCOM: '여행·외식', MSCI: '증권·금융', WELL: '부동산', PLD: '부동산', EQIX: '부동산', DLR: '부동산', SPG: '부동산', PSA: '부동산', O: '부동산', CCI: '부동산', VICI: '부동산', TT: '기계·산업재', PH: '기계·산업재', HWM: '방산·항공우주',
  NOC: '방산·항공우주', LHX: '방산·항공우주', IBM: '소프트웨어', SHW: '소재·화학', BBY: '유통·쇼핑', TJX: '유통·쇼핑', ROST: '유통·쇼핑', CTAS: '기계·산업재', URI: '기계·산업재', GWW: '기계·산업재', FERG: '건설·건자재', IDXX: '의료기기·병원', PAYX: '소프트웨어', CPAY: '증권·금융', AXP: '증권·금융',
};

export const OTHER = '기타';

export function sectorGroup(market: Market, symbol: string, name: string, industry: string | null | undefined): string {
  if (market === 'kr') {
    if (KR_FIX[symbol]) return KR_FIX[symbol];
    if (!industry) return OTHER;
    if (industry.startsWith('64992')) return KR_BANK.test(name) ? '은행·금융' : '지주회사';
    return KR.find(([re]) => re.test(industry))?.[1] ?? OTHER;
  }
  return US_FIX[symbol] ?? (industry ? US.find(([re]) => re.test(industry))?.[1] : undefined) ?? OTHER;
}

/** 같은 회사 주식이 두 줄로 올라오는 것 (의결권만 다름). 섹터 크기를 두 번 세지 않게 하나는 뺀다 */
export const TWIN = new Set(['GOOG', 'FOX', 'NWS', 'UA', 'LBTYK', 'LLYVK', 'FWONA', 'BRK/A', 'HEI/A', 'LEN/B', 'BF/A']);

/** 화면에 쓰는 이름: 한글 이름이 없는 미국 종목은 짧게, (ADR) 같은 꼬리는 뗀다 */
const US_NAME: Record<string, string> = { TSM: 'TSMC', AMD: 'AMD', IBM: 'IBM', MMM: '3M', T: 'AT&T', UPS: 'UPS', RTX: 'RTX', TJX: 'TJX', MRSH: '마쉬', META: '메타', AMZN: '아마존', GOOGL: '구글(알파벳)', TSLA: '테슬라', PLTR: '팔란티어', JPM: 'JP모건', WMT: '월마트', COST: '코스트코' };
export function plainName(market: Market, symbol: string, name: string): string {
  if (market === 'kr') return name.replace(/\(Reg\.S\)$/, '');
  return US_NAME[symbol] ?? name.replace(/\(ADR\)|\(The\)/g, '').replace(/(,?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.|PLC|plc|p\.l\.c\.|S\.p\.A\.|N\.V\.|Ltd\.?|Limited|SE|ADS|Common Stock|Class [A-Z]))+\s*$/, '').trim();
}
