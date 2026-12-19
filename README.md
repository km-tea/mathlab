# 수학 연구소 (6학년 수학 인크리멘탈 게임 예시)

문제를 풀면 코인과 2배 부스트를 얻고, 코인으로 일꾼을 고용해 자동 생산량을 늘리는 게임입니다.
단원: 분수의 나눗셈 / 소수의 나눗셈 / 비와 비율 / 비례배분 (난이도 하·중·상)

## 설치 순서
1. **Neon**: 프로젝트 생성 → SQL Editor에서 `schema.sql` 실행 → Connection string 복사
2. **GitHub**: 이 폴더 전체를 저장소에 업로드
3. **Netlify**: GitHub 저장소 연결 → Site configuration > Environment variables에 3개 등록
   - `DATABASE_URL` : Neon 연결 문자열
   - `APP_SECRET` : 아무도 모르는 긴 임의 문자열 (로그인·정답 보안용)
   - `TEACHER_CODE` : 교사 가입용 인증 코드 (교사만 아는 값)
4. 환경변수를 넣거나 바꾼 뒤에는 Netlify **Deploys > Trigger deploy**로 다시 배포해야 반영돼요.
5. `사이트주소/api/health`를 열어 설정을 점검해요. (DATABASE_URL, APP_SECRET, TEACHER_CODE가 true, db가 ok면 정상)
6. 사이트에서 **교사 가입**(인증 코드 입력) → 로그인 → 교사 화면의 **학생 계정 만들기**에서 학생 계정을 만들어요.

## 보안 구조
- 코인 계산·구매·정답 판정·보상 지급은 모두 서버(`netlify/functions/api.js`)가 처리 → 학생이 개발자도구로 조작 불가
- 문제 토큰에는 정답이 들어 있지 않음 (서버 비밀키로 만든 증표만 포함)
- 접속하지 않은 시간의 수익은 최대 8시간까지 계산

## 협동 모드(3~4명) 확장 아이디어
- `users.group_id`가 이미 준비되어 있음 → `groups`, `group_state` 테이블 추가
- 공동 연구소(공유 코인·건물)에 모둠원이 각자 문제를 풀어 기여, 모둠원별 기여도는 `answers`로 집계
- 처음에는 20초 폴링(`/sync`)으로 충분, 실시간이 필요해지면 그때 검토
