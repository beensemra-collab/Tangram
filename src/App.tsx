import { useCallback, useEffect, useMemo, useState } from 'react';
import { LETTER_CURRICULUM } from './game/pieces';
import { TOTAL_PUZZLE_COUNT, getAllPuzzlesFlat, getPuzzlesForId } from './game/allPuzzles';
import {
  SaveState,
  consumeRecoveryNotice,
  isCurriculumEntryUnlocked,
  loadSaveState,
  persistSaveState,
  recordPuzzleSolved,
  resetGameProgress,
} from './game/storage';
import {
  MaterialPaletteId,
  SoundProfileId,
  WoodThemeId,
  applyThemeToDocument,
  getNextHarmonyCombo,
  getStudioTheme,
} from './game/themes';
import { playHarmonyChime, setAudioConfig } from './game/audio';
import { triggerHaptic } from './game/haptics';
import { HomeScreen } from './components/HomeScreen';
import { LetterSelectScreen } from './components/LetterSelectScreen';
import { PuzzleListScreen } from './components/PuzzleListScreen';
import { GameBoard } from './components/GameBoard';

type Screen = 'title' | 'letters' | 'puzzles' | 'playing';

function getInitialScreen(): { screen: Screen; letterId: string; puzzleId: string } {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const requested = params.get('letter') ?? 'T';
      const list = getPuzzlesForId(requested);
      const first = list[0] ?? getPuzzlesForId('T')[0];
      return { screen: 'playing', letterId: first.letterId, puzzleId: first.id };
    }
  }
  const firstT = getPuzzlesForId('T')[0];
  return { screen: 'title', letterId: 'T', puzzleId: firstT.id };
}

export default function App() {
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [recoveryToast, setRecoveryToast] = useState<boolean>(() => consumeRecoveryNotice());
  const initial = getInitialScreen();
  const [screen, setScreen] = useState<Screen>(initial.screen);
  const [selectedLetterId, setSelectedLetterId] = useState<string>(initial.letterId);
  const [activePuzzleId, setActivePuzzleId] = useState<string>(initial.puzzleId);

  const studioTheme = useMemo(() => getStudioTheme(save.woodTheme), [save.woodTheme]);
  const allPuzzles = useMemo(() => getAllPuzzlesFlat(), []);
  const entryPuzzleIds = useMemo(
    () => LETTER_CURRICULUM.map((e) => getPuzzlesForId(e.id).map((p) => p.id)),
    []
  );

  useEffect(() => {
    applyThemeToDocument(save.woodTheme);
  }, [save.woodTheme]);

  useEffect(() => {
    setAudioConfig(save.soundProfile, studioTheme.acoustic);
  }, [save.soundProfile, studioTheme.acoustic]);

  useEffect(() => {
    persistSaveState(save);
  }, [save]);

  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  const selectWoodTheme = useCallback((id: WoodThemeId) => {
    const t = getStudioTheme(id);
    setSave((prev) => ({
      ...prev,
      woodTheme: id,
      theme: t.isDark ? 'dark' : 'light',
    }));
    triggerHaptic('slider');
  }, []);

  const selectMaterial = useCallback((id: MaterialPaletteId) => {
    setSave((prev) => ({ ...prev, materialPalette: id }));
    triggerHaptic('slider');
  }, []);

  const selectSound = useCallback((id: SoundProfileId) => {
    setSave((prev) => ({ ...prev, soundProfile: id }));
    triggerHaptic('slider');
  }, []);

  const toggleTheme = useCallback(() => {
    setSave((prev) => {
      const cur = getStudioTheme(prev.woodTheme);
      const nextId: WoodThemeId = cur.isDark ? 'walnut' : 'night';
      return {
        ...prev,
        woodTheme: nextId,
        theme: cur.isDark ? 'light' : 'dark',
      };
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const handleHarmony = useCallback(() => {
    setSave((prev) => {
      const next = getNextHarmonyCombo(prev.woodTheme, prev.materialPalette, prev.soundProfile);
      const nextTheme = getStudioTheme(next.theme);
      setAudioConfig(next.sound, nextTheme.acoustic);
      playHarmonyChime(prev.soundEnabled);
      triggerHaptic('place');
      return {
        ...prev,
        woodTheme: next.theme,
        theme: nextTheme.isDark ? 'dark' : 'light',
        materialPalette: next.material,
        soundProfile: next.sound,
      };
    });
  }, []);

  const handlePlay = useCallback(() => {
    for (let i = 0; i < LETTER_CURRICULUM.length; i++) {
      const unlocked = isCurriculumEntryUnlocked(i, entryPuzzleIds, save);
      if (!unlocked) break;
      const entry = LETTER_CURRICULUM[i];
      const list = getPuzzlesForId(entry.id);
      const unsolved = list.find((p) => (save.starsByPuzzle[p.id] ?? 0) === 0);
      if (unsolved) {
        setSelectedLetterId(entry.id);
        setActivePuzzleId(unsolved.id);
        setScreen('playing');
        return;
      }
    }
    const first = getPuzzlesForId('T')[0];
    setSelectedLetterId('T');
    setActivePuzzleId(first.id);
    setScreen('playing');
  }, [save, entryPuzzleIds]);

  const activeList = useMemo(() => getPuzzlesForId(selectedLetterId), [selectedLetterId]);
  const activePuzzleIndex = activeList.findIndex((p) => p.id === activePuzzleId);
  const activePuzzle = activeList[Math.max(0, activePuzzleIndex)] ?? getPuzzlesForId('T')[0];

  const currEntryIndex = LETTER_CURRICULUM.findIndex((e) => e.id === activePuzzle.letterId);
  const hasNextInLetter = activePuzzleIndex < activeList.length - 1;
  const hasNextEntry = currEntryIndex >= 0 && currEntryIndex < LETTER_CURRICULUM.length - 1;
  const hasNext = hasNextInLetter || hasNextEntry;
  const nextLabel = hasNextInLetter
    ? 'Sonraki Bulmaca'
    : hasNextEntry
      ? `${LETTER_CURRICULUM[currEntryIndex + 1].title}’ne Geç`
      : 'Listeye Dön';

  const handleSolved = useCallback(
    (_earnedStars: 1 | 2 | 3, hintsUsed: number) => {
      const list = getPuzzlesForId(activePuzzle.letterId);
      setSave((prev) => {
        const { next } = recordPuzzleSolved(
          prev,
          activePuzzle.letterId,
          activePuzzle.id,
          activePuzzle.index,
          list.length,
          hintsUsed
        );
        return next;
      });
    },
    [activePuzzle]
  );

  const handleResetAllProgress = useCallback(() => {
    setSave((prev) => resetGameProgress(prev));
    const firstT = getPuzzlesForId('T')[0];
    setSelectedLetterId('T');
    setActivePuzzleId(firstT.id);
    triggerHaptic('place');
  }, []);

  const solvedCount = useMemo(
    () => allPuzzles.filter((p) => (save.starsByPuzzle[p.id] ?? 0) > 0).length,
    [allPuzzles, save.starsByPuzzle]
  );
  const totalStars = useMemo(
    () => allPuzzles.reduce((s, p) => s + (save.starsByPuzzle[p.id] ?? 0), 0),
    [allPuzzles, save.starsByPuzzle]
  );

  if (screen === 'title') {
    return (
      <HomeScreen
        studioTheme={studioTheme}
        woodTheme={save.woodTheme}
        materialPalette={save.materialPalette}
        soundProfile={save.soundProfile}
        soundEnabled={save.soundEnabled}
        solvedCount={solvedCount}
        totalCount={TOTAL_PUZZLE_COUNT}
        totalStars={totalStars}
        maxStars={TOTAL_PUZZLE_COUNT * 3}
        recoveryToast={recoveryToast}
        onDismissRecovery={() => setRecoveryToast(false)}
        onToggleTheme={toggleTheme}
        onToggleSound={toggleSound}
        onSelectTheme={selectWoodTheme}
        onSelectMaterial={selectMaterial}
        onSelectSound={selectSound}
        onHarmony={handleHarmony}
        onPlay={handlePlay}
        onOpenLetters={() => setScreen('letters')}
        onResetProgress={handleResetAllProgress}
      />
    );
  }

  if (screen === 'letters') {
    return (
      <LetterSelectScreen
        save={save}
        studioTheme={studioTheme}
        onToggleTheme={toggleTheme}
        onBack={() => setScreen('title')}
        onSelectLetter={(letterId) => {
          setSelectedLetterId(letterId);
          setScreen('puzzles');
        }}
      />
    );
  }

  if (screen === 'puzzles') {
    return (
      <PuzzleListScreen
        letterId={selectedLetterId}
        save={save}
        studioTheme={studioTheme}
        materialPalette={save.materialPalette}
        onToggleTheme={toggleTheme}
        onBack={() => setScreen('letters')}
        onHome={() => setScreen('title')}
        onSelectPuzzle={(puzzleId) => {
          setActivePuzzleId(puzzleId);
          setScreen('playing');
        }}
      />
    );
  }

  return (
    <GameBoard
      puzzle={activePuzzle}
      studioTheme={studioTheme}
      woodTheme={save.woodTheme}
      materialPalette={save.materialPalette}
      soundProfile={save.soundProfile}
      soundEnabled={save.soundEnabled}
      hasNext={hasNext}
      nextLabel={nextLabel}
      onToggleTheme={toggleTheme}
      onToggleSound={toggleSound}
      onSelectTheme={selectWoodTheme}
      onSelectMaterial={selectMaterial}
      onSelectSound={selectSound}
      onHarmony={handleHarmony}
      onBack={() => setScreen('puzzles')}
      onHome={() => setScreen('title')}
      onResetAllProgress={handleResetAllProgress}
      onSolved={handleSolved}
      onNext={() => {
        if (hasNextInLetter) {
          setActivePuzzleId(activeList[activePuzzleIndex + 1].id);
        } else if (hasNextEntry) {
          const nextEntry = LETTER_CURRICULUM[currEntryIndex + 1];
          const nextFirst = getPuzzlesForId(nextEntry.id)[0];
          setSelectedLetterId(nextEntry.id);
          setActivePuzzleId(nextFirst.id);
        } else {
          setScreen('puzzles');
        }
      }}
    />
  );
}
