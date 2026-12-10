# dtryx-watch

디트릭스(Dtryx) 예매 플랫폼의 극장 목록이 바뀌는지 매일 확인합니다.
[daiso-mcp](https://github.com/hmmhmmhm/daiso-mcp) 의 디트릭스 극장 목록과 차이도 함께 봅니다.

## 동작

- GitHub Actions 가 매일 09:30 (KST) `src/watch.ts` 를 실행합니다.
- 비교 대상
  1. 디트릭스 극장 목록 vs 지난 기준(`data/state.json`)
  2. 디트릭스 극장 목록 vs daiso-mcp main 의 디트릭스 카탈로그
- 바뀐 것이 있으면 `dtryx-change` 라벨 이슈를 열고 기준을 갱신해 커밋합니다.
- 조회가 실패하면 `dtryx-error` 라벨 이슈를 엽니다. 이미 열려 있으면 코멘트를 남깁니다.
  목록 API 는 문서화된 공개 API 가 아니어서, 경로나 파라미터가 바뀌었다는 신호일 수 있습니다.

## 실행

Node 24 이상에서 `.ts` 를 그대로 실행합니다. 실행에 필요한 패키지는 없고, 타입 검사용 개발 패키지만 있습니다.

```bash
npm run check                               # 확인만, 기준 저장 안 함, 알림 없음
node src/watch.ts --data-dir local          # 로컬용 상태 폴더 (git 제외), Windows 알림
npm test && npm run typecheck
```

종료 코드: `0` 변경 없음 / `10` 변경 있음 / `2` 조회 실패

Actions 탭에서 `Dtryx watch` 를 수동 실행할 때 `simulate` 를 켜면 기준에서 극장 하나를 지운 상태로
돌려 알림 경로를 시험할 수 있습니다. 이때 기준은 커밋하지 않습니다.
