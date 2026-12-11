export type MapId = 'scotland' | 'ireland' | 'thailand' | 'iceland' | 'dubai';

export type ClanColor = 'red' | 'blue' | 'yellow' | 'purple';

export type TileKind = 'food' | 'energy' | 'settlement';

const DEFAULT_TILE_LABELS = { food: 'ฟาร์มอาหาร', energy: 'ฟาร์มพลังงาน', settlement: 'ชุมชน' };
const DUBAI_TILE_LABELS = { food: 'เหมืองแร่', energy: 'บ่อน้ำมัน', settlement: 'อาคาร' };

export function getTileLabelsTh(mapId: MapId): Readonly<Record<TileKind, string>> {
  return mapId === 'dubai' ? DUBAI_TILE_LABELS : DEFAULT_TILE_LABELS;
}

export type TerrainType =
  | 'food'
  | 'energy'
  | 'blank'
  | 'settlement'
  | 'castle'
  | 'cathedral'
  | 'round_tower';

export interface HexCoord {
  q: number;
  r: number;
}

export interface HexSpace {
  id: string;
  coord: HexCoord;
  terrain: TerrainType;
  nameTh?: string;
  regionTh?: string;
  settlementGroupId?: string;
  castleId?: string;
  cathedralId?: string;
  roundTowerId?: string;
  blockedIn23P?: boolean;
  isPort?: boolean;
  isCrossing?: boolean;
  isGeothermal?: boolean;
  isOffshore?: boolean;
  isLandmark?: boolean;
  isHillOfTara?: boolean;
}

export interface SettlementGroup {
  id: string;
  nameTh: string;
  size: 1 | 2 | 3 | 4;
  spaceIds: string[];
  /** Standard payouts [1st, 2nd, (3rd)] when more than 1 clan has tiles in the settlement */
  payouts: number[];
  /** Points awarded when a single clan occupies every space in the settlement */
  soloBonus: number;
}

export interface Tile {
  id: string;
  kind: TileKind;
  /** 1 for food/energy; 1..4 for settlement influence */
  value: number;
}

export interface PlacedTile {
  tile: Tile;
  ownerId: string;
  clan: ClanColor;
  placedTurn: number;
}

export interface BoardMap {
  id: MapId;
  nameTh: string;
  subtitleTh: string;
  descriptionTh: string;
  spaces: HexSpace[];
  settlementGroups: SettlementGroup[];
  edinburghCastleId?: string;
  stirlingCastleId?: string;
  invergarryCastleId?: string;
  blarneyCastleId?: string;
  hillOfTaraSpaceId?: string;
}

export interface CastleState {
  id: string;
  spaceId: string;
  nameTh: string;
  controllerId: string | null;
  controllerClan: ClanColor | null;
  points: number;
}

export interface CathedralState {
  id: string;
  spaceId: string;
  nameTh: string;
  claimedByPlayerId: string | null;
  claimedByClan: ClanColor | null;
  claimedFromSpaceId?: string;
}

export type RoundTowerEffectType =
  | 'immediate_points'
  | 'extra_turn'
  | 'endgame_per_castle'
  | 'endgame_per_settlement'
  | 'endgame_per_food_cluster'
  | 'endgame_per_energy_cluster'
  | 'endgame_per_offshore'
  | 'endgame_flat';

export interface RoundTowerToken {
  id: string;
  titleTh: string;
  descriptionTh: string;
  badgeTh: string;
  effectType: RoundTowerEffectType;
  value: number;
}

export interface RoundTowerState {
  id: string;
  spaceId: string;
  nameTh: string;
  token: RoundTowerToken;
  claimedByPlayerId: string | null;
  claimedByClan: ClanColor | null;
}

export type MissionCondition =
  | { type: 'control_castles'; count: number }
  | { type: 'control_specific_castles'; castleIds: string[] }
  | { type: 'adjacent_castles'; count: number }
  | { type: 'adjacent_cathedrals'; count: number }
  | { type: 'adjacent_round_towers'; count: number }
  | { type: 'farm_cluster_size'; kind: 'food' | 'energy' | 'any'; minSize: number }
  | { type: 'farm_cluster_count'; kind: 'food' | 'energy' | 'any'; minSize: number; count: number }
  | { type: 'total_tiles_kind'; kind: 'food' | 'energy' | 'settlement'; count: number }
  | { type: 'balanced_farms'; eachCount: number }
  | { type: 'port_or_offshore_tiles'; count: number }
  | { type: 'geothermal_tiles'; count: number }
  | { type: 'connected_network_size'; minSize: number }
  | { type: 'connect_spaces'; spaceIds: string[] }
  | { type: 'settlement_sole_control'; count: number }
  | { type: 'settlement_participated'; count: number }
  | { type: 'settlement_large_participated'; minGroupSize: number; count: number }
  | { type: 'adjacent_to_space'; spaceId: string; minTiles: number }
  | { type: 'connect_castles'; count: number }
  | { type: 'round_towers_claimed'; count: number };

export interface SecretMissionCard {
  id: string;
  titleTh: string;
  descriptionTh: string;
  points: number;
  target: number;
  condition: MissionCondition;
}

export interface PublicMissionCard {
  id: string;
  titleTh: string;
  descriptionTh: string;
  firstPlacePoints: number;
  secondPlacePoints: number;
  target: number;
  condition: MissionCondition;
  claimedFirstByPlayerId: string | null;
  claimedSecondByPlayerIds: string[];
}

export interface MissionProgress {
  missionId: string;
  current: number;
  target: number;
  completed: boolean;
  labelTh: string;
}

export interface PlayerState {
  id: string;
  name: string;
  clan: ClanColor;
  seatIndex: number;
  score: number;
  handTile: Tile | null;
  tileBag: Tile[];
  remainingTilesCount: number;
  removedTilesCount: number;
  secretMissions: SecretMissionCard[];
  roundTowerTokens: RoundTowerToken[];
  isConnected: boolean;
}

export interface SanitizedPlayerState {
  id: string;
  name: string;
  clan: ClanColor;
  seatIndex: number;
  score: number;
  /** Visible only to the owning player while the game is in progress */
  handTile: Tile | null;
  remainingTilesCount: number;
  removedTilesCount: number;
  /** Visible only to the owning player during play; revealed to all when finished */
  secretMissions: SecretMissionCard[];
  secretMissionCount: number;
  roundTowerTokens: RoundTowerToken[];
  isConnected: boolean;
}

export type InGameScoreCategory = 'food' | 'energy' | 'settlement' | 'coastal' | 'publicMission' | 'roundTower' | 'mapBonus';

export interface InGameScoreAward {
  playerId: string;
  category: InGameScoreCategory;
  points: number;
}

export interface ActionLogEntry {
  id: string;
  turn: number;
  playerId: string;
  playerName: string;
  clan: ClanColor;
  spaceId: string;
  spaceNameTh: string;
  tile: Tile;
  pointsGained: number;
  scoreAwards?: InGameScoreAward[];
  breakdownTh: string[];
  summaryTh: string;
  timestamp: number;
}

export interface SettlementAwardPreview {
  groupId: string;
  groupNameTh: string;
  awards: Array<{
    playerId: string;
    clan: ClanColor;
    points: number;
    isSolo: boolean;
  }>;
}

export interface CastleChangePreview {
  castleId: string;
  castleNameTh: string;
  previousControllerId: string | null;
  newControllerId: string | null;
  previousClan: ClanColor | null;
  newClan: ClanColor | null;
}

export interface MovePreview {
  spaceId: string;
  tile: Tile;
  isLegal: boolean;
  reasonTh?: string;
  immediatePoints: number;
  farmClusterPoints: number;
  farmClusterSpaceIds: string[];
  portOrOffshorePoints: number;
  mapBonuses?: Array<{ labelTh: string; points: number; spaceIds: string[] }>;
  settlementCompletions: SettlementAwardPreview[];
  castleChanges: CastleChangePreview[];
  cathedralClaimed?: {
    cathedralId: string;
    cathedralNameTh: string;
  };
  roundTowerClaimed?: {
    roundTowerId: string;
    roundTowerNameTh: string;
    token: RoundTowerToken;
    immediatePoints: number;
    grantsExtraTurn: boolean;
  };
  publicMissionsClaimed: Array<{
    missionId: string;
    titleTh: string;
    rank: 1 | 2;
    points: number;
  }>;
  totalPointsForActivePlayer: number;
  highlightsSpaceIds: string[];
}

export interface FinalPlayerScore {
  playerId: string;
  playerName: string;
  clan: ClanColor;
  inGameScore: number;
  incompleteSettlementScore: number;
  castleScore: number;
  castleCount: number;
  secretMissionScore: number;
  secretMissionDetails: Array<{
    mission: SecretMissionCard;
    completed: boolean;
    points: number;
  }>;
  roundTowerEndgameScore: number;
  roundTowerDetails: Array<{
    token: RoundTowerToken;
    points: number;
  }>;
  totalScore: number;
  rank: number;
  tieBreakerNoteTh?: string;
}

export interface GameOverSummary {
  winnerIds: string[];
  isSharedVictory: boolean;
  tieBreakerUsedTh?: string;
  standings: FinalPlayerScore[];
}

export interface GameState {
  roomCode: string;
  mapId: MapId;
  phase: 'playing' | 'finished';
  turnNumber: number;
  activePlayerIndex: number;
  playerOrder: string[];
  players: Record<string, PlayerState>;
  boardPlacements: Record<string, PlacedTile>;
  castles: Record<string, CastleState>;
  cathedrals: Record<string, CathedralState>;
  roundTowers: Record<string, RoundTowerState>;
  publicMissions: PublicMissionCard[];
  secretMissionDeck: SecretMissionCard[];
  blockedSpaceIds: string[];
  actionLog: ActionLogEntry[];
  lastMove?: {
    spaceId: string;
    playerId: string;
    clan: ClanColor;
    pointsGained: number;
    timestamp: number;
  };
  gameOverSummary?: GameOverSummary;
}

export interface SanitizedGameState {
  roomCode: string;
  mapId: MapId;
  phase: 'playing' | 'finished';
  turnNumber: number;
  activePlayerIndex: number;
  playerOrder: string[];
  players: Record<string, SanitizedPlayerState>;
  boardPlacements: Record<string, PlacedTile>;
  castles: Record<string, CastleState>;
  cathedrals: Record<string, CathedralState>;
  roundTowers: Record<string, RoundTowerState>;
  publicMissions: PublicMissionCard[];
  secretMissionDeckCount: number;
  blockedSpaceIds: string[];
  actionLog: ActionLogEntry[];
  viewerPlayerId: string | null;
  legalSpaceIds: string[];
  lastMove?: {
    spaceId: string;
    playerId: string;
    clan: ClanColor;
    pointsGained: number;
    timestamp: number;
  };
  gameOverSummary?: GameOverSummary;
}

export interface RoomPlayer {
  id: string;
  name: string;
  clan: ClanColor;
  isHost: boolean;
  isConnected: boolean;
}

export type RoomVisibility = 'public' | 'private';

export interface PublicRoomSummary {
  roomCode: string;
  mapId: MapId;
  hostName: string;
  playerCount: number;
}

export interface RoomLobbyState {
  roomCode: string;
  hostId: string;
  mapId: MapId;
  visibility: RoomVisibility;
  players: RoomPlayer[];
  status: 'lobby' | 'playing' | 'finished';
}

export type ClientToServerMessage =
  | { type: 'create_room'; playerName: string; clan?: ClanColor; mapId?: MapId; visibility?: RoomVisibility }
  | { type: 'list_rooms' }
  | { type: 'join_room'; roomCode: string; playerName: string; clan?: ClanColor }
  | { type: 'reconnect'; roomCode: string; sessionToken: string }
  | { type: 'select_clan'; clan: ClanColor }
  | { type: 'select_map'; mapId: MapId }
  | { type: 'start_game' }
  | { type: 'place_tile'; spaceId: string }
  | { type: 'rematch' }
  | { type: 'return_to_lobby' }
  | { type: 'leave_room' }
  | { type: 'ping' };

export type ServerToClientMessage =
  | { type: 'public_rooms'; rooms: PublicRoomSummary[] }
  | {
      type: 'room_joined';
      roomCode: string;
      playerId: string;
      sessionToken: string;
      lobby: RoomLobbyState;
    }
  | { type: 'lobby_state'; lobby: RoomLobbyState }
  | { type: 'game_state'; state: SanitizedGameState; lobby: RoomLobbyState }
  | { type: 'error'; code: string; messageTh: string }
  | { type: 'room_closed'; messageTh: string }
  | { type: 'pong' };

export const CLAN_META: Record<
  ClanColor,
  { nameTh: string; shortTh: string; color: string; lightColor: string; darkColor: string }
> = {
  red: {
    nameTh: 'ตระกูลกุหลาบแดง',
    shortTh: 'แดง',
    color: '#C94A3D',
    lightColor: '#FCE8E6',
    darkColor: '#8E2A20',
  },
  blue: {
    nameTh: 'ตระกูลวารีคราม',
    shortTh: 'น้ำเงิน',
    color: '#2F6F9F',
    lightColor: '#E3F0FA',
    darkColor: '#1B496B',
  },
  yellow: {
    nameTh: 'ตระกูลสุริยาทอง',
    shortTh: 'เหลือง',
    color: '#D49B27',
    lightColor: '#FDF5DF',
    darkColor: '#8F640F',
  },
  purple: {
    nameTh: 'ตระกูลทิวาครามม่วง',
    shortTh: 'ม่วง',
    color: '#7B4FA3',
    lightColor: '#F1E8FA',
    darkColor: '#502F6E',
  },
};
