# GitHub Pages 배포 가이드

## 🚀 자동 배포 설정

이 프로젝트는 GitHub Actions를 사용하여 자동으로 GitHub Pages에 배포됩니다.

### 워크플로우 설명

#### 1. `deploy.yml` - 자동 배포 워크플로우
- **트리거**: `main` 브랜치에 push할 때 자동 실행
- **동작**:
  1. 코드 체크아웃
  2. Node.js 설정 (v18)
  3. 의존성 설치
  4. 프론트엔드 빌드
  5. GitHub Pages에 자동 배포
  6. 배포 상태 알림

#### 2. `build-test.yml` - 빌드 검증 워크플로우
- **트리거**: PR 또는 push할 때 실행
- **동작**:
  1. Node.js v18, v20에서 빌드 테스트
  2. TypeScript 타입 검사
  3. 빌드 결과물 검증
  4. 빌드 크기 체크

## 📋 설정 단계

### Step 1: GitHub 저장소 설정

1. GitHub에서 저장소로 이동
2. **Settings** → **Pages** 클릭
3. **Build and deployment** 섹션에서:
   - **Source**: `Deploy from a branch` 선택
   - **Branch**: `gh-pages` / `root` 선택
4. **Save** 클릭

### Step 2: 리포지토리 Secrets (필요시)

특별한 Secrets 설정은 필요하지 않습니다. GitHub는 `GITHUB_TOKEN`을 자동 제공합니다.

### Step 3: 첫 배포

```bash
# main 브랜치에 push
git push origin main
```

GitHub Actions가 자동으로:
1. 코드를 빌드
2. `gh-pages` 브랜치에 배포
3. GitHub Pages에서 접근 가능

## 🔗 배포된 사이트 접근

배포가 완료되면 아래 URL에서 접근 가능:

```
https://jangdoin-sudo.github.io/ParticleLifeSim-v1/
```

> ⚠️ **주의**: vite.config.ts의 `base`는 GitHub Pages 저장소명을 기반으로 설정됩니다.
> 저장소명이 다르면 vite.config.ts의 `base: '/ParticleLifeSim-v1/'` 부분을 수정하세요.

## 🔍 배포 상태 확인

1. GitHub 저장소 메인 페이지로 이동
2. **Actions** 탭 클릭
3. 최근 워크플로우 확인
   - ✅ 초록색: 배포 성공
   - ❌ 빨강색: 배포 실패

## 🚨 문제 해결

### 1. 배포가 시작되지 않음
- **확인사항**:
  - `.github/workflows/deploy.yml` 파일이 존재하는가?
  - `main` 브랜치에 push했는가?
  - GitHub Pages가 설정되었는가?

### 2. 빌드 실패
- **로그 확인**:
  1. GitHub Actions 탭에서 실패한 워크플로우 클릭
  2. `build` 작업 클릭
  3. 에러 메시지 확인
  
- **흔한 원인**:
  - 의존성 설치 실패 → `package.json` 확인
  - TypeScript 오류 → 타입 체크
  - 환경 변수 누락 → `.env` 파일 확인

### 3. 404 오류
- **원인**: 잘못된 base URL
- **해결**:
  ```typescript
  // vite.config.ts
  base: '/ParticleLifeSim-v1/'  // 저장소명 확인
  ```

### 4. CORS 오류 (Firebase)
- 배포 후 Firebase 연동이 필요한 경우:
  1. Firebase Console에서 웹 앱 등록
  2. 도메인 추가: `https://jangdoin-sudo.github.io`
  3. `firebase-config.json` 설정

## 📊 성능 최적화

현재 워크플로우는 다음을 포함합니다:

- **Code Splitting**: React를 별도 번들로 분리
- **Minification**: Terser를 사용한 최소화
- **Source Map 비활성화**: 프로덕션 크기 감소
- **캐싱**: npm 캐시 사용으로 빌드 속도 향상

## 🔄 수동 배포

GitHub Actions를 거치지 않고 수동 배포:

```bash
# 로컬에서 빌드
npm run build --prefix frontend

# gh-pages 브랜치에 배포 (권장: gh-pages 패키지 사용)
npm install --save-dev gh-pages
npx gh-pages -d frontend/dist
```

## 📝 커스터마이징

### 워크플로우 수정

배포 시 추가 작업이 필요한 경우 `.github/workflows/deploy.yml` 수정:

```yaml
- name: Custom Task
  run: |
    echo "Custom deployment step"
```

### Node.js 버전 변경

```yaml
node-version: [18.x, 20.x, 21.x]  # 테스트할 버전들
```

## 🎯 다음 단계

1. ✅ GitHub Pages 설정 완료
2. ✅ 워크플로우 파일 추가 완료
3. 📋 필요한 경우:
   - Firebase 설정
   - 커스텀 도메인 연결
   - CI/CD 고급 설정

## 📚 참고 자료

- [GitHub Pages 공식 문서](https://docs.github.com/en/pages)
- [GitHub Actions 공식 문서](https://docs.github.com/en/actions)
- [Vite 배포 가이드](https://vitejs.dev/guide/static-deploy.html#github-pages)

---

**배포 완료!** 🎉
GitHub에서 자동으로 빌드되고 GitHub Pages에 배포됩니다.
