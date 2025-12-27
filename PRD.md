# 🍽️ 맛집 크롤러 & 랭킹 시스템 PRD

## 1. 프로젝트 개요

### 1.1 목적
특정 도시의 식당/펍/카페(브런치) 정보를 자동 수집하고, 가중치 기반 점수로 정렬하여 구글 스프레드시트에 정리

### 1.2 사용 지역
- 시드니 CBD (호주)
- 오클랜드, 퀸스타운 등 (뉴질랜드)
- **확장 가능**: 도시명만 변경하면 어디든 적용

### 1.3 기술 스택
```
Runtime: Node.js 20+
크롤링: Puppeteer + Cheerio
API: Google Places API (옵션)
스프레드시트: Google Sheets API
감정분석: Sentiment (npm)
```

---

## 2. 핵심 기능

### 2.1 크롤링 대상
| 소스 | 방식 | 수집 데이터 |
|------|------|-------------|
| Google Maps | Puppeteer 크롤링 | 평점, 리뷰수, 리뷰텍스트 |
| TripAdvisor | Puppeteer 크롤링 | 평점, 리뷰수, 랭킹 |

### 2.2 카테고리
```javascript
const CATEGORIES = {
  RESTAURANT: 'restaurant',
  PUB: 'pub OR bar',
  CAFE: 'cafe OR brunch'
};
```

---

## 3. 데이터 스키마

### 3.1 수집 필드
```typescript
interface Place {
  // 기본 정보
  id: string;                  // 고유 ID (해시)
  name: string;                // 상호명
  category: 'RESTAURANT' | 'PUB' | 'CAFE';
  cuisineType: string;         // 한식, 이탈리안, 브런치 등
  
  // 위치
  city: string;                // Sydney, Auckland 등
  area: string;                // CBD, Circular Quay 등
  address: string;             // 전체 주소
  googleMapsUrl: string;       // 구글맵 링크
  
  // 평가 데이터
  rating: number;              // 1.0 ~ 5.0
  reviewCount: number;         // 총 리뷰 수
  priceLevel: number;          // 1-4 ($ ~ $$$$)
  
  // 분석 데이터
  sentimentScore: number;      // -1.0 ~ 1.0 (리뷰 감정)
  weightedScore: number;       // 최종 점수
  
  // 메타
  crawledAt: Date;
  source: 'google' | 'tripadvisor';
}
```

---

## 4. 가중치 점수 알고리즘

### 4.1 공식
```javascript
weightedScore = (rating × W1) + (log10(reviewCount) × W2) + (sentimentScore × W3)

// 기본 가중치
const WEIGHTS = {
  W1_RATING: 0.5,        // 평점 (50%)
  W2_REVIEW_COUNT: 0.3,  // 리뷰수 (30%) - 로그 스케일
  W3_SENTIMENT: 0.2      // 여론/감정 (20%)
};
```

### 4.2 정규화
```javascript
// 모든 값을 0-1 범위로 정규화
normalizedRating = rating / 5;
normalizedReviewCount = log10(reviewCount + 1) / log10(maxReviewCount + 1);
normalizedSentiment = (sentimentScore + 1) / 2;
```

### 4.3 예시
| 가게 | 평점 | 리뷰수 | 감정 | 최종점수 |
|------|------|--------|------|----------|
| A카페 | 4.8 | 2000 | 0.8 | 0.89 |
| B펍 | 4.5 | 500 | 0.6 | 0.76 |
| C식당 | 4.9 | 50 | 0.9 | 0.71 |

---

## 5. 프로젝트 구조

```
sydney-food-crawler/
├── package.json
├── .env                    # API 키, 설정
├── config/
│   └── cities.json         # 도시별 검색 설정
├── src/
│   ├── index.js            # 메인 엔트리
│   ├── crawlers/
│   │   ├── google.js       # 구글맵 크롤러
│   │   └── tripadvisor.js  # 트립어드바이저 크롤러
│   ├── analyzers/
│   │   └── sentiment.js    # 감정 분석
│   ├── scorers/
│   │   └── weighted.js     # 가중치 계산
│   └── exporters/
│       └── sheets.js       # 구글 시트 내보내기
├── data/
│   └── results/            # 크롤링 결과 JSON
└── README.md
```

---

## 6. 도시 설정 (config/cities.json)

```json
{
  "sydney": {
    "name": "Sydney",
    "country": "Australia",
    "searchAreas": [
      "Sydney CBD",
      "Circular Quay",
      "Darling Harbour",
      "The Rocks",
      "Barangaroo"
    ],
    "searchRadius": "2km"
  },
  "auckland": {
    "name": "Auckland",
    "country": "New Zealand",
    "searchAreas": [
      "Auckland CBD",
      "Viaduct Harbour",
      "Ponsonby",
      "Britomart",
      "Wynyard Quarter"
    ],
    "searchRadius": "3km"
  },
  "queenstown": {
    "name": "Queenstown",
    "country": "New Zealand",
    "searchAreas": [
      "Queenstown Central",
      "Queenstown Bay",
      "Frankton"
    ],
    "searchRadius": "5km"
  }
}
```

---

## 7. 실행 플로우

```
┌─────────────────────────────────────────────────────────────┐
│  1. 설정 로드                                                │
│     - 도시 선택 (sydney / auckland / queenstown)            │
│     - 카테고리 선택 (restaurant / pub / cafe / all)         │
└─────────────────────────────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  2. 크롤링 (Puppeteer)                                       │
│     - Google Maps 검색 결과 수집                             │
│     - 각 장소별 상세 페이지 방문                              │
│     - 리뷰 텍스트 수집 (상위 20개)                            │
└─────────────────────────────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  3. 데이터 분석                                              │
│     - 리뷰 감정 분석 (Sentiment npm)                         │
│     - 가중치 점수 계산                                       │
│     - 중복 제거 & 정렬                                       │
└─────────────────────────────────────────────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  4. 내보내기                                                 │
│     - JSON 파일 저장 (백업)                                  │
│     - Google Sheets API로 스프레드시트 업데이트              │
└─────────────────────────────────────────────────────────────┘
```

---

## 8. CLI 사용법

```bash
# 기본 실행 (시드니, 전체 카테고리)
npm run crawl

# 도시 지정
npm run crawl -- --city=auckland

# 카테고리 지정
npm run crawl -- --city=queenstown --category=cafe

# 결과 개수 제한
npm run crawl -- --city=sydney --limit=50

# 스프레드시트 업데이트만
npm run export -- --city=sydney
```

---

## 9. Google Sheets 출력 형식

### 9.1 시트 구조
| 순위 | 이름 | 카테고리 | 지역 | 평점 | 리뷰수 | 감정점수 | 최종점수 | 가격대 | 구글맵 |
|------|------|----------|------|------|--------|----------|----------|--------|--------|
| 1 | The Grounds | CAFE | Alexandria | 4.6 | 12,453 | 0.82 | 0.91 | $$ | [링크] |
| 2 | Aria | RESTAURANT | Circular Quay | 4.7 | 3,211 | 0.78 | 0.87 | $$$$ | [링크] |

### 9.2 시트 탭 구성
- **All**: 전체 통합 (가중치 순)
- **Restaurants**: 식당만
- **Pubs**: 펍/바만
- **Cafes**: 카페/브런치만

---

## 10. 의존성

```json
{
  "dependencies": {
    "puppeteer": "^21.0.0",
    "cheerio": "^1.0.0-rc.12",
    "sentiment": "^5.0.2",
    "googleapis": "^126.0.0",
    "dotenv": "^16.3.1",
    "commander": "^11.0.0",
    "ora": "^7.0.1",
    "chalk": "^5.3.0"
  }
}
```

---

## 11. 환경변수 (.env)

```env
# Google Sheets API
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
SPREADSHEET_ID=your-spreadsheet-id

# 크롤링 설정
CRAWL_DELAY_MS=2000          # 요청 간격 (차단 방지)
MAX_REVIEWS_PER_PLACE=20     # 장소당 수집할 리뷰 수
HEADLESS=true                # 브라우저 숨김 모드
```

---

## 12. 제약사항 & 주의사항

### 12.1 크롤링 제한
- Google Maps는 과도한 크롤링 시 IP 차단 가능
- 요청 간 2-3초 딜레이 필수
- 하루 500개 이상 크롤링 시 프록시 권장

### 12.2 법적 고려
- robots.txt 준수
- 개인 용도로만 사용
- 상업적 재배포 금지

### 12.3 데이터 정확도
- 리뷰 감정 분석은 영어 기준 (한글 리뷰는 정확도 낮음)
- 평점/리뷰수는 크롤링 시점 기준

---

## 13. 개발 일정 (예상)

| 단계 | 작업 | 예상 시간 |
|------|------|-----------|
| 1 | 프로젝트 셋업 & 구조 | 30분 |
| 2 | Google Maps 크롤러 | 2시간 |
| 3 | 감정 분석 & 점수 계산 | 1시간 |
| 4 | Google Sheets 연동 | 1시간 |
| 5 | CLI & 설정 | 30분 |
| 6 | 테스트 & 디버깅 | 1시간 |
| **총계** | | **~6시간** |

---

## 14. 향후 확장

- [ ] TripAdvisor 크롤러 추가
- [ ] 한글 리뷰 감정 분석 (Naver CLOVA)
- [ ] 스케줄링 (매주 자동 업데이트)
- [ ] 웹 대시보드 UI
- [ ] 가격대별 필터링
- [ ] 영업시간 수집

---

## 15. 바로 시작하기

```bash
# 1. 의존성 설치
npm install

# 2. 환경변수 설정
cp .env.example .env
# .env 파일 편집

# 3. 실행
npm run crawl -- --city=sydney --category=all
```
