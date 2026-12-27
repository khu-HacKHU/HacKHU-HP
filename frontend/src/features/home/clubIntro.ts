export const intro = {
  title: '경희대학교 최초의 정보보안 동아리',
  label: '경희대학교 정보보안 동아리',
  lines: [
    '해쿠의 포너블 스터디는 매주 열립니다.',
    '각자 짠 코드를 나란히 놓고',
    '어디서부터 풀이가 달라졌는지 살펴봅니다.',
  ],
}

export const activities = [
  {
    title: '포너블 스터디',
    heading: '한 줄씩 실행해 보는 시간',
    body: '짧은 C 프로그램을 놓고 디버거로 한 줄씩 따라갑니다. 실행하기 전에 메모리가 어떻게 바뀔지 각자 예상하고, 실제 결과와 어디서 달라졌는지 함께 살펴봅니다.',
    books: [0, 8],
  },
  {
    title: '팀 프로젝트',
    heading: '이번엔 출제자 쪽에서',
    body: '팀을 꾸려 CTF 문제를 만듭니다. 다른 팀원이 먼저 풀어 보고, 예상하지 못한 풀이가 나오면 문제와 해설을 함께 다듬습니다.',
    books: [2, 3],
  },
  {
    title: '대학 연합 CTF',
    heading: '대회가 끝나고 남는 것',
    body: '다른 대학 보안 동아리와 함께 CTF를 엽니다. 대회가 끝나면 풀지 못한 문제도 다시 펼쳐 보고, 풀이 과정을 라이트업으로 남깁니다.',
    books: [1, 6],
  },
]

export const join = {
  beginner: {
    question: '보안 공부가 처음이어도 괜찮나요?',
    answer:
      '네. 경희대학교 학생이라면 전공, 학년, 보안 경험에 관계없이 참여할 수 있습니다. 정기 스터디에서 보안의 기초부터 함께 공부합니다.',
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
