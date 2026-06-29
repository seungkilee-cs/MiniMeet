# MiniMeet

MiniMeet는 React, NestJS, Socket.IO, WebRTC, Redis, MySQL, MongoDB,
Elasticsearch, Protocol Buffers로 만든 소규모 팀용 영상 회의 애플리케이션입니다.

현재 흐름은 통화 중심입니다. 사용자는 사용자/표시 이름과 방 이름을 입력하고, 그린룸에서
카메라/마이크를 미리 확인한 뒤, 라이브 스테이지에서 메쉬 WebRTC 통화를
시작하고 사이드 드로어에서 멤버와 채팅을 확인합니다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [개발 환경](./docs/DEVELOPMENT.md) | 설치, 환경 변수, 실행, 테스트, protobuf 코드 생성 |
| [아키텍처](./docs/ARCHITECTURE.md) | 클라이언트/서버 구조, 저장소 경계, 데이터 흐름 |
| [API](./docs/API.md) | HTTP 엔드포인트와 요청/응답 참고 |
| [실시간 프로토콜](./docs/REALTIME.md) | Socket.IO 이벤트, protobuf 페이로드, WebRTC 시그널링 |
| [운영](./docs/OPERATIONS.md) | Docker 서비스, 배포 설정, 보안 체크리스트, 문제 해결 |
| [Protocol Buffers](./proto/README.md) | 스키마 구성과 Buf/ts-proto 생성 규칙 |

## 빠른 시작

```bash
# 루트: protobuf 도구
npm install

# 백엔드
cd minimeet-server
npm install
cp .env.example .env
npm run start:dev

# 프론트엔드(새 터미널)
cd minimeet-client
npm install
npm start
```

로컬 인프라(MySQL, MongoDB, Redis, Elasticsearch)는 루트에서 실행합니다.

```bash
docker-compose up -d
```

프론트엔드는 <http://localhost:3000>, 백엔드는 기본적으로
<http://localhost:3001>에서 실행됩니다. 새 데이터베이스에서는 먼저 `/users` API로 사용자를 만들고, 현재 클라이언트가 `/auth/token/:userId`로 보내는 값이 실제 사용자 ID와 일치해야 합니다.

## 주요 기능

- 로비, 그린룸, 영상 스테이지, 멤버/채팅 드로어를 포함한 React UI
- JWT 인증과 Redis 기반 세션 관리
- protobuf 바이너리 프레임을 사용하는 Socket.IO 실시간 이벤트
- 메쉬 WebRTC 통화, 마이크/카메라 토글, 활성 화자 표시, 타일 고정
- MySQL(TypeORM) 기반 사용자/방/메시지 저장
- MongoDB 기반 분석/통화 지표
- Elasticsearch 검색 도우미

자세한 내용은 루트 [README.md](./README.md)와 `docs/` 문서를 참고하세요.
