export const intro = {
  title: '경희대학교 최초의 정보보안 동아리',
  label: '경희대학교 정보보안 동아리',
  lines: [
    '전공이나 학년, 보안 경험에 관계없이',
    '정보보안에 관심 있는 경희대 학생이라면',
    '누구나 환영합니다.',
  ],
}

export const activities = [
  {
    title: '포너블 스터디',
    heading: '보안의 기초부터',
    body: '포너블은 프로그램의 취약점을 다루는 분야입니다. 스터디에서는 보안의 기초부터 함께 공부합니다.',
  },
  {
    title: '팀 프로젝트',
    heading: 'CTF 문제 출제',
    body: '팀을 꾸려 보안 대회인 CTF에 출제할 문제를 만듭니다.',
  },
  {
    title: '대학 연합 CTF',
    heading: '다른 대학 동아리와의 교류전',
    body: '여러 대학의 동아리가 보안 문제를 풀며 실력을 겨루는 대회입니다.',
  },
]

export const join = {
  beginner: {
    question: '보안 공부가 처음이어도 괜찮나요?',
    answer:
      '네. 경희대학교 학생이라면 전공, 학년, 보안 경험에 관계없이 참여할 수 있습니다. 포너블 스터디에서 보안의 기초부터 함께 공부합니다.',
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
