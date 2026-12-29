export interface CharacterStats {
  speed: number;
  power: number;
  focus: number;
}

export interface BallonDorPower {
  type: string;
  name: string;
  badge?: string;
  description: string;
  durationSeconds?: number;
  chargesPerQuiz?: number;
  streakBonus?: number;
  multiplier?: number;
}

export interface CharacterItem {
  id: string;
  name: string;
  title: string;
  category: 'football' | 'superhero' | 'anime' | 'legend' | string;
  tier: 'Starter' | 'Pro' | 'Elite' | 'Epic' | 'Legendary' | 'Mythic' | 'GOAT' | string;
  price: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  skinColor: string;
  hairColor: string;
  jerseyNumber?: string;
  hasBallonDor?: boolean;
  ballonDorPower?: BallonDorPower;
  hasSoccerBall?: boolean;
  hasAura?: boolean;
  auraColor?: string;
  description: string;
  unlockedByDefault?: boolean;
  stats: CharacterStats;
  photoUrl?: string;
  robloxConfig?: {
    faceType?: string;
    hairType?: string;
    skinTone?: string;
    hasBeard?: boolean;
    club?: string;
    headwear?: string;
    cape?: boolean;
    accessory?: string;
    [key: string]: any;
  };
}

export interface StageEnvironment {
  id: string;
  name: string;
  description: string;
  groundColor: string;
  ambientColor: string;
  lightColor: string;
  fogColor: string;
  price: number;
}

export interface MathProblem {
  id: string;
  type: 'add-sub' | 'multiplication' | 'division' | 'mixed';
  terms?: number[];
  numA?: number;
  numB?: number;
  symbol?: string;
  correctAnswer: number;
  userAnswer?: number;
  isCorrect?: boolean;
  timeTakenSeconds?: number;
  hasDecimals?: boolean;
  decimalPlaces?: number;
  formulaMode?: 'simple' | 'friends-5' | 'friends-10';
  digitsCount?: number;
  digits1?: number;
  digits2?: number;
  dividendDigits?: number;
  divisorDigits?: number;
}

export interface QuizSessionSummary {
  id: string;
  date: string;
  categoryTitle: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  coinsEarned: number;
  timeSpentSeconds: number;
  averageTimePerQuestion: number;
  problems: MathProblem[];
}

export interface SocialOutboxFriendRequest {
  id: string;
  toId?: string;
  toEmail?: string;
  toNickname?: string;
  toAvatarId?: string;
  status?: 'pending' | 'cancelled';
  createdAt: string;
}

export interface SocialOutboxFriendResponse {
  requestId: string;
  fromId?: string;
  fromEmail?: string;
  status: 'accepted' | 'declined';
  updatedAt: string;
}

export interface SocialOutboxCardTrade {
  id: string;
  toId?: string;
  toEmail?: string;
  toNickname?: string;
  toAvatarId?: string;
  offeredCardId: string;
  requestedCardId: string;
  status?: 'pending' | 'cancelled';
  createdAt: string;
  updatedAt?: string;
}

export interface SocialOutboxTradeResponse {
  tradeId: string;
  fromId?: string;
  fromEmail?: string;
  offeredCardId: string;
  requestedCardId: string;
  status: 'accepted' | 'declined';
  updatedAt: string;
}

export interface SocialOutboxState {
  email?: string;
  friendRequests?: SocialOutboxFriendRequest[];
  friendResponses?: SocialOutboxFriendResponse[];
  cardTrades?: SocialOutboxCardTrade[];
  tradeResponses?: SocialOutboxTradeResponse[];
}

export interface UserStats {
  totalSolved: number;
  totalCorrect: number;
  totalCoinsEarned: number;
  bestStreak: number;
  dailyStreak?: number;
  lastActiveDate?: string;
  duelWins?: number;
  duelLosses?: number;
  teacherCoinsUpdatedAt?: string;
  claimedMissionIds?: string[];
  lastWheelSpinAt?: string;
  characterCounts?: Record<string, number>;
  socialOutbox?: SocialOutboxState;
  savedSquads?: SavedSquadPreset[];
}

export type FormationId = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1';

export interface UserSquad {
  formation: FormationId;
  slots: (string | null)[];
  managerId: string | null;
}

export interface SavedSquadPreset {
  id: string;
  name: string;
  squad: UserSquad;
  updatedAt: string;
}

export interface UserAccount {
  email: string;
  nickname: string;
  role: 'student' | 'teacher';
  coins: number;
  unlockedCharacters: string[];
  characterCounts?: Record<string, number>;
  equippedCharacterId: string;
  squad?: UserSquad;
  stats: UserStats;
  history: QuizSessionSummary[];
}

export interface StudentRosterRecord {
  id: string;
  name: string;
  email: string;
  grade: string;
  coins: number;
  totalSolved: number;
  totalCorrect: number;
  accuracy: number;
  bestStreak: number;
  dailyStreak: number;
  lastActiveDate?: string;
  equippedCharacterId: string;
  unlockedCount?: number;
  unlockedCharacters?: string[];
  characterCounts?: Record<string, number>;
  squad?: UserSquad;
  duelWins?: number;
  duelLosses?: number;
  socialOutbox?: SocialOutboxState;
  lastActive: string;
}

export interface PublicPlayerProfile {
  id: string;
  email: string;
  nickname: string;
  coins: number;
  accuracy: number;
  totalSolved: number;
  totalCorrect: number;
  bestStreak: number;
  dailyStreak: number;
  duelWins: number;
  duelLosses: number;
  equippedCharacterId: string;
  unlockedCharacters: string[];
  characterCounts: Record<string, number>;
  squad: UserSquad;
}

export interface FriendRequestRecord {
  id: string;
  senderId?: string;
  senderEmail: string;
  senderNickname: string;
  senderAvatarId: string;
  receiverId?: string;
  receiverEmail: string;
  receiverNickname: string;
  receiverAvatarId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface CardTradeRecord {
  id: string;
  senderId?: string;
  senderEmail: string;
  senderNickname: string;
  senderAvatarId: string;
  receiverId?: string;
  receiverEmail: string;
  receiverNickname: string;
  receiverAvatarId: string;
  offeredCardId: string;
  requestedCardId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
  updatedAt?: string;
}

export interface AddSubSettings {
  numbersCount: number;
  digitsCount: number;
  questionCount: number;
  timeLimitSeconds: number;
  formulaMode?: 'simple' | 'friends-5' | 'friends-10';
  hasDecimals?: boolean;
  decimalPlaces?: number;
}

export interface MultiplicationSettings {
  digits1: number;
  digits2: number;
  questionCount: number;
  timeLimitSeconds: number;
  hasDecimals?: boolean;
  decimalPlaces?: number;
}

export interface DivisionSettings {
  dividendDigits: number;
  divisorDigits: number;
  questionCount: number;
  timeLimitSeconds: number;
  hasDecimals?: boolean;
  decimalPlaces?: number;
}

export interface MixedSettings {
  includeAddSub: boolean;
  addSubCount: number;
  addSubNumbers: number;
  addSubDigits: number;
  addSubFormulaMode?: 'simple' | 'friends-5' | 'friends-10';
  addSubHasDecimals?: boolean;
  addSubDecimalPlaces?: number;

  includeMultiplication: boolean;
  multCount: number;
  multDigits1: number;
  multDigits2: number;
  multHasDecimals?: boolean;
  multDecimalPlaces?: number;

  includeDivision: boolean;
  divCount: number;
  divDividendDigits: number;
  divDivisorDigits: number;
  divHasDecimals?: boolean;
  divDecimalPlaces?: number;

  timeLimitSeconds: number;
}

export type DuelWagerType = 'coins' | 'character';

export interface DuelExamConfig {
  type: 'add-sub' | 'multiplication' | 'division' | 'mixed';
  questionCount: number;
  timeLimitSeconds: number;
  settings: AddSubSettings | MultiplicationSettings | DivisionSettings | MixedSettings;
  labelEn: string;
  labelAr: string;
  selectionMode: 'dual-pick' | 'mystery-wheel' | 'challenger-pick';
}

export interface OnlinePlayerPresence {
  clientId: string;
  email: string;
  nickname: string;
  coins: number;
  equippedCharacterId: string;
  unlockedCharacters: string[];
  characterCounts: Record<string, number>;
  accuracy: number;
  status: 'idle' | 'in-duel';
  invitesBlocked?: boolean;
}

export interface DuelMatchPlayerSummary {
  email: string;
  nickname: string;
  equippedCharacterId: string;
  score: number;
  totalQuestions: number;
  timeSeconds: number;
  timeMs?: number;
}

export interface DuelMatchRecord {
  id: string;
  createdAt: string;
  playerA: DuelMatchPlayerSummary;
  playerB: DuelMatchPlayerSummary;
  winnerEmail: string | 'draw' | 'void';
  voidReason?: 'both-zero' | 'player-left';
  wonBySpeed?: boolean;
  wagerType: DuelWagerType;
  wagerCoins?: number;
  playerACardId?: string;
  playerBCardId?: string;
  questionTypeLabelEn: string;
  questionTypeLabelAr: string;
  questionCount: number;
}
