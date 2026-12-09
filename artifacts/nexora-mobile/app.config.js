// app.json 을 그대로 쓰되, 사내 로컬 개발에서는 JUSTU_WEB_OUTPUT=single 로 서버 렌더링(SSR)을 끈다.
// (dev 서버 SSR 이 간헐적으로 "Invalid regular expression … Stack overflow" 를 내는 문제 회피)
module.exports = ({ config }) => ({
  ...config,
  web: { ...config.web, output: process.env.JUSTU_WEB_OUTPUT || config.web?.output },
});
