import React, { useEffect, useMemo, useRef, useState } from 'react';
import { UiIcons } from './UiIcons';
import { ContainerItem, ContainerSaveData } from '../types';

interface ContainerProps {
	slots: Array<ContainerItem | null>;
	isOpen: boolean;
	onToggle: () => void;
	onMoveSlot: (fromIndex: number, toIndex: number) => void;
	onDeleteSlot: (index: number) => void;
	onReleaseSlot: (index: number) => void;
	onLoadSlots: (slots: Array<ContainerItem | null>, fileName: string) => void;
	onSave?: () => void;
	loadedFileName: string;
	releaseCooldownUntil: number;
	onDropZoneChange?: (rect: { left: number; top: number; right: number; bottom: number } | null) => void;
}

const GRID_COLS = 5;
const GRID_ROWS = 3;
const TOTAL_SLOTS = GRID_COLS * GRID_ROWS;

const getDefaultFileName = () => {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `particle-container-${y}${m}${d}`;
};

export const Container: React.FC<ContainerProps> = ({
	slots,
	isOpen,
	onToggle,
	onMoveSlot,
	onDeleteSlot,
	onReleaseSlot,
	onLoadSlots,
	onSave,
	loadedFileName,
	releaseCooldownUntil,
	onDropZoneChange,
}) => {
	const panelRef = useRef<HTMLDivElement>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
	const [saveFileName, setSaveFileName] = useState(getDefaultFileName());
	const [isExpanded, setIsExpanded] = useState(false);
	const [currentTime, setCurrentTime] = useState(Date.now());

	const occupiedCount = useMemo(() => slots.filter(Boolean).length, [slots]);
	const remainingCooldownSeconds = Math.ceil(Math.max(0, releaseCooldownUntil - currentTime) / 1000);
	const isReleaseCoolingDown = remainingCooldownSeconds > 0;

	useEffect(() => {
		const now = Date.now();
		setCurrentTime(now);
		if (releaseCooldownUntil <= now) return;

		const interval = window.setInterval(() => {
			const currentTime = Date.now();
			setCurrentTime(currentTime);
			if (currentTime >= releaseCooldownUntil) window.clearInterval(interval);
		}, 250);
		return () => window.clearInterval(interval);
	}, [releaseCooldownUntil]);

	useEffect(() => {
		if (!onDropZoneChange) return;

		const reportRect = () => {
			if (!isOpen || !panelRef.current) {
				onDropZoneChange(null);
				return;
			}
			const rect = panelRef.current.getBoundingClientRect();
			onDropZoneChange({
				left: rect.left,
				top: rect.top,
				right: rect.right,
				bottom: rect.bottom,
			});
		};

		reportRect();
		window.addEventListener('resize', reportRect);
		window.addEventListener('scroll', reportRect, true);
		panelRef.current?.addEventListener('scroll', reportRect);
		return () => {
			window.removeEventListener('resize', reportRect);
			window.removeEventListener('scroll', reportRect, true);
			panelRef.current?.removeEventListener('scroll', reportRect);
		};
	}, [isOpen, slots, onDropZoneChange, isExpanded]);

	const handleDownload = () => {
		const saveData: ContainerSaveData = {
			version: 1,
			gridCols: GRID_COLS,
			gridRows: GRID_ROWS,
			savedAt: Date.now(),
			slots,
		};

		const finalName = saveFileName.trim().endsWith('.json')
			? saveFileName.trim()
			: `${saveFileName.trim() || getDefaultFileName()}.json`;

		const blob = new Blob([JSON.stringify(saveData, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = finalName;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		onSave?.();
		setIsSaveDialogOpen(false);
	};

	const handleLoadClick = () => {
		fileInputRef.current?.click();
	};

	const handleLoadFile = (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) return;

		const reader = new FileReader();
		reader.onload = (e) => {
			try {
				const content = String(e.target?.result || '');
				const parsed = JSON.parse(content) as ContainerSaveData;

				if (!parsed || !Array.isArray(parsed.slots)) {
					throw new Error('Invalid container JSON format');
				}

				const normalized = parsed.slots.slice(0, TOTAL_SLOTS);
				while (normalized.length < TOTAL_SLOTS) normalized.push(null);

				onLoadSlots(normalized, file.name);
			} catch (error) {
				console.error(error);
				alert('Invalid container file format.');
			}
		};

		reader.readAsText(file);
		event.target.value = '';
	};

	const panelClassName = `absolute right-[88px] top-[calc(50%+148px)] z-40 w-[270px] transition-all duration-500 ease-in-out ${
		isOpen ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 translate-x-8 pointer-events-none'
	}`;

	return (
		<>
			<div
				ref={panelRef}
				className={panelClassName}
				style={{
					transform: `translateY(${isExpanded ? 'calc(-50% - 104px)' : '-50%'}) ${isOpen ? 'translateX(0)' : 'translateX(32px)'}`
				}}
			>
				<div className={`bg-slate-800/80 backdrop-blur-md border border-slate-700 shadow-2xl p-4 space-y-3 overflow-hidden custom-scrollbar rounded-2xl max-h-[88vh]`}>
					<div className="flex items-center justify-between border-b border-slate-700/50 pb-2">
						<button
							onClick={() => setIsExpanded(!isExpanded)}
							className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors"
							title={isExpanded ? 'Collapse' : 'Expand'}
						>
							{isExpanded ? (
								<UiIcons.Collapse className="w-4 h-4" />
							) : (
								<UiIcons.Expand className="w-4 h-4" />
							)}
						</button>
						<div className="text-[15px] font-black text-blue-400 uppercase tracking-widest">
							Particle Container
						</div>
						<button
							onClick={onToggle}
							className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors"
							title="Close"
						>
							<UiIcons.Close className="w-4 h-4" />
						</button>
					</div>

					<div className={`overflow-y-auto custom-scrollbar pr-1 transition-all duration-500 ease-in-out ${isExpanded ? 'max-h-[416px]' : 'max-h-[208px]'}`}>
						<div className="grid grid-cols-2 gap-2">
							{slots.map((slot, index) => (
							<div
								key={`slot-${index}`}
								className={`h-24 rounded-lg border p-1.5 text-[10px] relative overflow-hidden transition-transform duration-150 ${
									slot
										? `bg-slate-900/70 border-blue-500/50 text-slate-200 ${isReleaseCoolingDown ? 'cursor-not-allowed' : 'cursor-pointer active:scale-95'}`
										: 'bg-slate-900/40 border-slate-700 text-slate-500'
								}`}
								draggable={Boolean(slot)}
								onClick={() => {
									if (slot && !isReleaseCoolingDown) onReleaseSlot(index);
								}}
								onDragStart={(e) => {
									if (!slot) return;
									e.dataTransfer.setData('text/plain', String(index));
									e.dataTransfer.effectAllowed = 'move';
								}}
								onDragOver={(e) => {
									e.preventDefault();
									e.dataTransfer.dropEffect = 'move';
								}}
								onDrop={(e) => {
									e.preventDefault();
									const from = Number(e.dataTransfer.getData('text/plain'));
									if (Number.isNaN(from) || from === index) return;
									onMoveSlot(from, index);
								}}
							>
								{slot ? (
									<>
										{slot.previewDataUrl && (
											<img
												src={slot.previewDataUrl}
												alt={slot.name}
												className="absolute inset-0 h-full w-full object-cover opacity-80"
											/>
										)}
										<div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-slate-900/10" />
										<button
											onClick={(e) => {
												e.stopPropagation();
												onDeleteSlot(index);
											}}
											className="absolute top-1 right-1 z-30 w-5 h-5 rounded-full bg-slate-700/95 hover:bg-slate-600 text-slate-100 flex items-center justify-center shadow-xl border border-slate-500"
											title="Delete"
										>
											<UiIcons.Close className="w-3 h-3" />
										</button>

										<div className="absolute top-1.5 left-1.5 right-7 z-10">
											<div className="font-medium truncate text-white">{slot.name}</div>
											<div className="text-slate-200">{slot.particles.length} particles</div>
										</div>

										<div className={`absolute bottom-1 left-1 right-1 z-10 text-[10px] text-center rounded px-1 py-0.5 ${
											isReleaseCoolingDown ? 'text-cyan-100 bg-cyan-950/85' : 'text-slate-200 bg-slate-900/45'
										}`}>
											{isReleaseCoolingDown ? `Available in ${remainingCooldownSeconds}s` : 'Click to send'}
										</div>
									</>
								) : (
									<div className="h-full w-full flex items-center justify-center">Empty Slot</div>
								)}
							</div>
							))}
						</div>
					</div>

					<div className="pt-2 border-t border-slate-700 space-y-2">
						<div className="flex items-center justify-between text-xs text-slate-400">
							<span>Loaded file</span>
							<span className="text-slate-200 truncate max-w-[260px]">{loadedFileName || '-'}</span>
						</div>

						<div className="flex gap-2">
							<button
								onClick={() => setIsSaveDialogOpen(true)}
								className="w-1/2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-base font-black text-white shadow-lg shadow-blue-900/40 transition-all active:scale-95 uppercase tracking-wider"
							>
								SAVE
							</button>
							<button
								onClick={handleLoadClick}
								className="w-1/2 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-base font-black text-slate-100 transition-all active:scale-95 uppercase tracking-wider"
							>
								LOAD
							</button>
						</div>

						<input
							ref={fileInputRef}
							type="file"
							accept=".json"
							className="hidden"
							onChange={handleLoadFile}
						/>
					</div>
				</div>
			</div>

			{isSaveDialogOpen && (
				<div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4">
					<div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
						<h4 className="text-sm font-semibold text-slate-100 mb-2">Choose a file name</h4>
						<input
							value={saveFileName}
							onChange={(e) => setSaveFileName(e.target.value)}
							className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100"
							placeholder="Enter a filename"
						/>
						<div className="mt-3 flex gap-2">
							<button
								onClick={() => setIsSaveDialogOpen(false)}
								className="w-1/2 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs text-slate-100"
							>
								Cancel
							</button>
							<button
								onClick={handleDownload}
								className="w-1/2 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs text-white"
							>
								Save
							</button>
						</div>
					</div>
				</div>
			)}
		</>
	);
};
