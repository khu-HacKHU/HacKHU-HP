export const intro = {
  title: '경희대학교 최초의 정보보안 동아리',
  label: '경희대학교 정보보안 동아리',
  lines: [
    '전공이나 학년, 보안 경험에 관계없이',
    '정보보안에 관심 있는 경희대 학생이라면',
    '누구나 환영합니다.',
  ],
}

export const siteRepo = 'https://github.com/khu-HacKHU/HacKHU-HP'

export const activities = [
  {
    title: '기초 스터디',
    heading: '보안의 기초부터',
    body: '시스템 해킹·리버싱과 웹 해킹을 공부합니다. 처음이어도 괜찮습니다.',
  },
  {
    title: '팀 프로젝트',
    heading: '이 홈페이지도 팀 프로젝트',
    body: '학기마다 팀을 나눠 프로젝트를 합니다. 다른 팀은 CWE 데이터셋과 연합 CTF를 맡았습니다.',
    repo: siteRepo,
  },
  {
    title: '대학 연합 CTF',
    heading: '5개 대학이 준비하는 HAWSH CTF',
    body: '5개 대학 보안 동아리가 함께 준비하고 있습니다. CTF는 보안 문제를 풀어 숨겨진 답을 찾는 대회입니다.',
  },
]

export const join = {
  beginner: {
    question: '보안 공부가 처음이어도 괜찮나요?',
    answer:
      '네. 경희대학교 학생이라면 전공, 학년, 보안 경험에 관계없이 참여할 수 있습니다. 기초 스터디에서 보안의 기초부터 함께 공부합니다.',
  },
  signup: {
    question: '홈페이지에 가입하면 동아리원이 되나요?',
    answer:
      '홈페이지 회원가입과 동아리 지원은 별도 절차입니다. 홈페이지에서 계정을 만든 뒤에는 운영진의 승인을 받아야 회원 전용 게시판을 이용할 수 있습니다.',
  },
  news: {
    question: '모집 소식은 어디서 확인하나요?',
    answer:
      '공지게시판에서 동아리 소식과 모집 안내를 확인해 주세요. 로그인하지 않아도 읽을 수 있습니다.',
  },
  contact: {
    question: '더 궁금한 점은 어디에 문의하나요?',
    answer: '동아리 이메일로 문의해 주세요.',
  },
}

export type Contact = { kind: 'email' | 'link'; address: string }

// 누구나 보는 화면이므로 개인 연락처를 넣지 않는다 (home/USER-STORIES 2절).
export const contacts: Contact[] = [
  { kind: 'email', address: 'khuhackhu@gmail.com' },
]
