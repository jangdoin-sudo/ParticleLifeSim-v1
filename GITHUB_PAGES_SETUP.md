# GitHub Pages 설정 체크리스트

## ✅ 완료된 작업

### 1. GitHub Actions 워크플로우 추가
- ✅ `.github/workflows/deploy.yml` - 자동 배포 워크플로우
- ✅ `.github/workflows/build-test.yml` - 빌드 테스트 워크플로우
- ✅ 모든 파일 GitHub에 푸시됨

### 2. 빌드 설정 최적화
- ✅ `vite.config.ts` 업데이트
  - GitHub Pages base path 설정
  - 프로덕션 빌드 최적화
  - Code splitting 설정
  - Minification 활성화

### 3. 배포 가이드 작성
- ✅ `DEPLOYMENT.md` - 상세한 배포 설정 및 문제 해결 가이드
- ✅ `scripts/deploy-gh-pages.sh` - 수동 배포 스크립트

---

## 🚀 배포 활성화 단계

### Step 1: GitHub 저장소 설정 (매우 중요!)

1. GitHub에서 저장소로 이동
   ```
   https://github.com/jangdoin-sudo/ParticleLifeSim-v1
   ```

2. **Settings** 탭 클릭

3. 왼쪽 사이드바에서 **Pages** 클릭

4. **Build and deployment** 섹션에서:
   - **Source**: `Deploy from a branch` 선택 (GitHub Actions는 자동)
   - 또는 **Source**: `GitHub Actions` 선택
   
5. **Save** 클릭

### Step 2: 첫 배포 확인

1. GitHub 저장소로 이동

2. **Actions** 탭 클릭

3. 최근 워크플로우 확인:
   - `deploy.yml` 워크플로우 실행 중 또는 완료됨
   - 초록색 ✅ = 배포 성공
   - 빨강색 ❌ = 배포 실패 (로그 확인)

### Step 3: 배포된 사이트 확인

배포가 완료되면 아래 주소에서 접근 가능:

```
https://jangdoin-sudo.github.io/ParticleLifeSim-v1/
```

> ⚠️ 첫 배포는 2-3분 소요될 수 있습니다.

---

## 📋 워크플로우 설명

### `deploy.yml` - 자동 배포
**언제 실행?**
- `main` 브랜치에 push할 때 자동 실행

**무엇을 함?**
1. 코드 체크아웃
2. Node.js v18 설정
3. npm 패키지 설치
4. 프론트엔드 빌드
5. GitHub Pages에 배포

**배포 순서:**
```
Push to main
    ↓
Build 작업 시작
    ↓
빌드 성공
    ↓
Deploy 작업 시작
    ↓
GitHub Pages 업데이트
    ↓
사이트 접근 가능 (1-3분 대기)
```

### `build-test.yml` - 빌드 검증
**언제 실행?**
- PR 생성/업데이트
- `main`, `develop` 브랜치에 push할 때

**무엇을 함?**
1. Node.js v18, v20에서 테스트
2. 의존성 설치
3. 프론트엔드 빌드
4. 빌드 결과물 검증
5. 빌드 크기 체크

---

## 🎯 자동 배포 흐름도

```
GitHub 저장소 (main)
        ↓
   git push origin main
        ↓
GitHub Actions 트리거 (deploy.yml)
        ↓
    build 작업
    ├─ Checkout 코드
    ├─ Node.js 설정
    ├─ npm install
    └─ npm run build --prefix frontend
        ↓
   배포 성공? ✅ / ❌
        ↓
    deploy 작업
    └─ GitHub Pages에 frontend/dist 배포
        ↓
gh-pages 브랜치 업데이트
        ↓
https://jangdoin-sudo.github.io/ParticleLifeSim-v1/ 접근 가능
```

---

## 🔄 수동으로 푸시해서 배포 테스트

현재 모든 파일이 커밋되고 푸시되었으므로:

1. GitHub에서 Actions 탭 확인
2. `deploy.yml` 워크플로우 실행 중 확인
3. 완료되면 사이트 접근

---

## 📊 배포 상태 확인 방법

### 방법 1: GitHub Actions (권장)
```
저장소 → Actions 탭 → 최근 워크플로우 클릭
```

### 방법 2: GitHub Pages 설정
```
저장소 → Settings → Pages → "Your site is live at" URL 확인
```

### 방법 3: 커맨드라인
```bash
# 최근 커밋 확인
git log --oneline -5

# 원격 브랜치 확인
git branch -r
```

---

## ⚡ 주요 기능

### 자동 배포
- ✅ `main` 브랜치에 push하면 자동 배포
- ✅ 별도 설정 불필요
- ✅ 빌드 실패 시 배포 중단

### 빌드 테스트
- ✅ PR/push 시 자동 빌드 테스트
- ✅ 여러 Node.js 버전 테스트
- ✅ 타입 체크
- ✅ 빌드 크기 모니터링

### 성능 최적화
- ✅ React 별도 번들 (Code Splitting)
- ✅ Terser 최소화
- ✅ Source map 비활성화 (프로덕션)
- ✅ npm 캐싱 (빠른 빌드)

---

## 🆘 문제 해결

### 1. Actions 탭이 없음
→ Repository Settings에서 "Make this repository public" 확인

### 2. 배포가 시작되지 않음
→ `.github/workflows/deploy.yml` 파일이 `main` 브랜치에 있는지 확인

### 3. 빌드 실패
→ Actions 탭에서 로그 확인 (빨강색 ❌ 클릭)

### 4. 404 오류
→ vite.config.ts의 `base` 경로가 올바른지 확인

---

## 📚 더 알아보기

- 상세 가이드: [DEPLOYMENT.md](./DEPLOYMENT.md)
- GitHub Pages 공식: https://docs.github.com/en/pages
- GitHub Actions 공식: https://docs.github.com/en/actions

---

## ✨ 완료!

모든 설정이 완료되었습니다. 이제 `main` 브랜치에 푸시하면 자동으로 배포됩니다! 🚀
