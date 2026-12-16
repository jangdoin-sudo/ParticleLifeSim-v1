#!/usr/bin/env sh

# 에러 발생시 스크립트 종료
set -e

# 프로덕션 빌드
echo "Building for production..."
npm run build --prefix frontend

# gh-pages 디렉토리로 이동
cd frontend/dist

# 커스텀 도메인 사용시
# echo 'example.com' > CNAME

# Git 저장소 초기화
git init
git add -A
git commit -m "Deploy to GitHub Pages"

# gh-pages 브랜치에 강제 푸시
git push -f https://github.com/jangdoin-sudo/ParticleLifeSim-v1.git master:gh-pages

cd -
echo "✅ Deployment complete!"
