/* ===================================================
   AJEDREZ DEL PAPI JHOHAN - GAME ENGINE, UI & MULTIPLAYER
   =================================================== */

// ==================== PIECE SYMBOLS ====================
const PIECE_SYMBOLS = {
    white: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
    black: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' }
};

const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
const COL_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_NAMES = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C', P: '' };

// ==================== CHESS ENGINE ====================
class ChessEngine {
    constructor() {
        this.reset();
    }

    reset() {
        this.board = this.createInitialBoard();
        this.currentTurn = 'white';
        this.moveHistory = [];
        this.capturedPieces = { white: [], black: [] };
        this.castlingRights = {
            whiteKingSide: true,
            whiteQueenSide: true,
            blackKingSide: true,
            blackQueenSide: true
        };
        this.enPassantTarget = null;
        this.gameOver = false;
        this.winner = null;
    }

    createInitialBoard() {
        const board = Array.from({ length: 8 }, () => Array(8).fill(null));
        const backRow = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

        for (let c = 0; c < 8; c++) {
            board[0][c] = { type: backRow[c], color: 'black' };
            board[1][c] = { type: 'P', color: 'black' };
            board[6][c] = { type: 'P', color: 'white' };
            board[7][c] = { type: backRow[c], color: 'white' };
        }

        return board;
    }

    getPiece(row, col) {
        if (row < 0 || row > 7 || col < 0 || col > 7) return null;
        return this.board[row][col];
    }

    isValid(row, col) {
        return row >= 0 && row <= 7 && col >= 0 && col <= 7;
    }

    getValidMoves(row, col) {
        const piece = this.getPiece(row, col);
        if (!piece) return [];

        switch (piece.type) {
            case 'P': return this.getPawnMoves(row, col, piece.color);
            case 'R': return this.getRookMoves(row, col, piece.color);
            case 'N': return this.getKnightMoves(row, col, piece.color);
            case 'B': return this.getBishopMoves(row, col, piece.color);
            case 'Q': return this.getQueenMoves(row, col, piece.color);
            case 'K': return this.getKingMoves(row, col, piece.color);
            default: return [];
        }
    }

    getPawnMoves(row, col, color) {
        const moves = [];
        const dir = color === 'white' ? -1 : 1;
        const startRow = color === 'white' ? 6 : 1;

        // Forward one
        const f1r = row + dir;
        if (this.isValid(f1r, col) && !this.board[f1r][col]) {
            moves.push({ row: f1r, col });

            // Forward two from start
            const f2r = row + 2 * dir;
            if (row === startRow && !this.board[f2r][col]) {
                moves.push({ row: f2r, col });
            }
        }

        // Diagonal captures
        for (const dc of [-1, 1]) {
            const nr = row + dir;
            const nc = col + dc;
            if (!this.isValid(nr, nc)) continue;

            const target = this.board[nr][nc];
            if (target && target.color !== color) {
                moves.push({ row: nr, col: nc });
            }

            // En passant
            if (this.enPassantTarget &&
                this.enPassantTarget.row === nr &&
                this.enPassantTarget.col === nc) {
                moves.push({ row: nr, col: nc, enPassant: true });
            }
        }

        return moves;
    }

    getSlidingMoves(row, col, color, directions) {
        const moves = [];
        for (const [dr, dc] of directions) {
            let r = row + dr;
            let c = col + dc;
            while (this.isValid(r, c)) {
                const target = this.board[r][c];
                if (!target) {
                    moves.push({ row: r, col: c });
                } else {
                    if (target.color !== color) {
                        moves.push({ row: r, col: c });
                    }
                    break;
                }
                r += dr;
                c += dc;
            }
        }
        return moves;
    }

    getRookMoves(row, col, color) {
        return this.getSlidingMoves(row, col, color, [[0, 1], [0, -1], [1, 0], [-1, 0]]);
    }

    getBishopMoves(row, col, color) {
        return this.getSlidingMoves(row, col, color, [[1, 1], [1, -1], [-1, 1], [-1, -1]]);
    }

    getQueenMoves(row, col, color) {
        return this.getSlidingMoves(row, col, color, [
            [0, 1], [0, -1], [1, 0], [-1, 0],
            [1, 1], [1, -1], [-1, 1], [-1, -1]
        ]);
    }

    getKnightMoves(row, col, color) {
        const moves = [];
        const offsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2],
                         [1, -2], [1, 2], [2, -1], [2, 1]];
        for (const [dr, dc] of offsets) {
            const r = row + dr;
            const c = col + dc;
            if (this.isValid(r, c)) {
                const target = this.board[r][c];
                if (!target || target.color !== color) {
                    moves.push({ row: r, col: c });
                }
            }
        }
        return moves;
    }

    getKingMoves(row, col, color) {
        const moves = [];

        // Normal king moves
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const r = row + dr;
                const c = col + dc;
                if (this.isValid(r, c)) {
                    const target = this.board[r][c];
                    if (!target || target.color !== color) {
                        moves.push({ row: r, col: c });
                    }
                }
            }
        }

        // Castling (no check validation as per game rules)
        const prefix = color === 'white' ? 'white' : 'black';
        const kingRow = color === 'white' ? 7 : 0;

        // Verify king is on expected square
        if (row === kingRow && col === 4) {
            // King side
            if (this.castlingRights[prefix + 'KingSide']) {
                const rook = this.board[kingRow][7];
                if (rook && rook.type === 'R' && rook.color === color &&
                    !this.board[kingRow][5] && !this.board[kingRow][6]) {
                    moves.push({ row: kingRow, col: 6, castling: 'kingSide' });
                }
            }
            // Queen side
            if (this.castlingRights[prefix + 'QueenSide']) {
                const rook = this.board[kingRow][0];
                if (rook && rook.type === 'R' && rook.color === color &&
                    !this.board[kingRow][1] && !this.board[kingRow][2] && !this.board[kingRow][3]) {
                    moves.push({ row: kingRow, col: 2, castling: 'queenSide' });
                }
            }
        }

        return moves;
    }

    makeMove(from, to, promotionPiece) {
        const piece = this.board[from.row][from.col];
        if (!piece) return null;

        const captured = this.board[to.row][to.col];
        let isEnPassant = false;
        let isCastling = false;
        let isPromotion = false;
        let capturedPiece = captured;

        // En passant detection
        if (piece.type === 'P' && this.enPassantTarget &&
            to.row === this.enPassantTarget.row && to.col === this.enPassantTarget.col) {
            isEnPassant = true;
            capturedPiece = this.board[from.row][to.col];
            this.board[from.row][to.col] = null;
        }

        // Move piece
        this.board[to.row][to.col] = piece;
        this.board[from.row][from.col] = null;

        // Castling execution
        if (piece.type === 'K' && Math.abs(to.col - from.col) === 2) {
            isCastling = true;
            if (to.col === 6) {
                // King side
                this.board[to.row][5] = this.board[to.row][7];
                this.board[to.row][7] = null;
            } else if (to.col === 2) {
                // Queen side
                this.board[to.row][3] = this.board[to.row][0];
                this.board[to.row][0] = null;
            }
        }

        // Pawn promotion
        const promoRow = piece.color === 'white' ? 0 : 7;
        if (piece.type === 'P' && to.row === promoRow) {
            isPromotion = true;
            this.board[to.row][to.col] = {
                type: promotionPiece || 'Q',
                color: piece.color
            };
        }

        // Update en passant target
        if (piece.type === 'P' && Math.abs(to.row - from.row) === 2) {
            this.enPassantTarget = {
                row: (from.row + to.row) / 2,
                col: from.col
            };
        } else {
            this.enPassantTarget = null;
        }

        // Update castling rights
        if (piece.type === 'K') {
            const prefix = piece.color === 'white' ? 'white' : 'black';
            this.castlingRights[prefix + 'KingSide'] = false;
            this.castlingRights[prefix + 'QueenSide'] = false;
        }
        if (piece.type === 'R') {
            if (from.row === 7 && from.col === 0) this.castlingRights.whiteQueenSide = false;
            if (from.row === 7 && from.col === 7) this.castlingRights.whiteKingSide = false;
            if (from.row === 0 && from.col === 0) this.castlingRights.blackQueenSide = false;
            if (from.row === 0 && from.col === 7) this.castlingRights.blackKingSide = false;
        }
        // If a rook square is captured, revoke that castling right
        if (to.row === 7 && to.col === 0) this.castlingRights.whiteQueenSide = false;
        if (to.row === 7 && to.col === 7) this.castlingRights.whiteKingSide = false;
        if (to.row === 0 && to.col === 0) this.castlingRights.blackQueenSide = false;
        if (to.row === 0 && to.col === 7) this.castlingRights.blackKingSide = false;

        // Track captures
        if (capturedPiece) {
            this.capturedPieces[piece.color].push(capturedPiece);
        }

        // Check if king was captured → game over
        if (capturedPiece && capturedPiece.type === 'K') {
            this.gameOver = true;
            this.winner = piece.color;
        }

        // Build notation
        const notation = this.buildNotation(from, to, piece, capturedPiece, isCastling, isEnPassant, isPromotion, promotionPiece);

        // Switch turn
        this.currentTurn = this.currentTurn === 'white' ? 'black' : 'white';

        // Record move
        this.moveHistory.push({
            from, to, piece: { ...piece },
            captured: capturedPiece ? { ...capturedPiece } : null,
            notation,
            isCastling, isEnPassant, isPromotion,
            promotionPiece
        });

        return {
            notation,
            captured: capturedPiece,
            gameOver: this.gameOver,
            winner: this.winner,
            isCastling,
            isEnPassant,
            isPromotion
        };
    }

    buildNotation(from, to, piece, captured, isCastling, isEnPassant, isPromotion, promoPiece) {
        if (isCastling) {
            return to.col === 6 ? 'O-O' : 'O-O-O';
        }

        let notation = '';

        if (piece.type !== 'P') {
            notation += PIECE_NAMES[piece.type] || piece.type;
        }

        if (captured) {
            if (piece.type === 'P') {
                notation += COL_NAMES[from.col];
            }
            notation += 'x';
        }

        notation += COL_NAMES[to.col] + (8 - to.row);

        if (isPromotion) {
            notation += '=' + (PIECE_NAMES[promoPiece] || promoPiece);
        }

        if (isEnPassant) {
            notation += ' e.p.';
        }

        return notation;
    }

    isPromotionMove(from, to) {
        const piece = this.getPiece(from.row, from.col);
        if (!piece || piece.type !== 'P') return false;
        const promoRow = piece.color === 'white' ? 0 : 7;
        return to.row === promoRow;
    }

    getLastMove() {
        if (this.moveHistory.length === 0) return null;
        return this.moveHistory[this.moveHistory.length - 1];
    }

    getState() {
        return {
            board: JSON.parse(JSON.stringify(this.board)),
            currentTurn: this.currentTurn,
            moveHistory: JSON.parse(JSON.stringify(this.moveHistory)),
            capturedPieces: JSON.parse(JSON.stringify(this.capturedPieces)),
            castlingRights: { ...this.castlingRights },
            enPassantTarget: this.enPassantTarget ? { ...this.enPassantTarget } : null,
            gameOver: this.gameOver,
            winner: this.winner
        };
    }

    loadState(state) {
        if (!state) return;
        this.board = state.board;
        this.currentTurn = state.currentTurn;
        this.moveHistory = state.moveHistory || [];
        this.capturedPieces = state.capturedPieces || { white: [], black: [] };
        this.castlingRights = state.castlingRights || {
            whiteKingSide: true, whiteQueenSide: true,
            blackKingSide: true, blackQueenSide: true
        };
        this.enPassantTarget = state.enPassantTarget || null;
        this.gameOver = !!state.gameOver;
        this.winner = state.winner || null;
    }
}


// ==================== UI MANAGER ====================
class ChessUI {
    constructor() {
        this.boardEl = document.getElementById('chess-board');
        this.selectedSquare = null;
        this.validMoves = [];
        this.playerColor = 'white';
        this.flipped = false;
        this.allowBothColors = false;
        this.onMoveCallback = null;
        this.onPromotionCallback = null;
    }

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        const screen = document.getElementById(screenId);
        if (screen) screen.classList.add('active');
    }

    setPlayerColor(color) {
        this.playerColor = color;
        this.flipped = color === 'black';

        document.getElementById('player-name').textContent = 'Tú';
        document.getElementById('opponent-name').textContent = 'Oponente';
        document.getElementById('player-color').textContent = color === 'white' ? '● Blancas' : '● Negras';
        document.getElementById('opponent-color').textContent = color === 'white' ? '● Negras' : '● Blancas';

        const playerAvatar = document.querySelector('.player-avatar-you');
        const opponentAvatar = document.querySelector('.opponent-avatar');
        if (typeof getPieceHTML === 'function') {
            playerAvatar.innerHTML = getPieceHTML(color, 'K');
            opponentAvatar.innerHTML = getPieceHTML(color === 'white' ? 'black' : 'white', 'K');
        } else {
            playerAvatar.textContent = color === 'white' ? '♔' : '♚';
            opponentAvatar.textContent = color === 'white' ? '♚' : '♔';
        }
    }

    renderBoard(engine) {
        this.boardEl.innerHTML = '';

        for (let displayRow = 0; displayRow < 8; displayRow++) {
            for (let displayCol = 0; displayCol < 8; displayCol++) {
                const row = this.flipped ? (7 - displayRow) : displayRow;
                const col = this.flipped ? (7 - displayCol) : displayCol;

                const square = document.createElement('div');
                const isLight = (displayRow + displayCol) % 2 === 0;
                square.className = `square ${isLight ? 'light' : 'dark'}`;
                square.dataset.row = row;
                square.dataset.col = col;

                // Coordinate labels
                if (displayCol === 0) {
                    const rowLabel = document.createElement('span');
                    rowLabel.className = 'coord-row';
                    rowLabel.textContent = 8 - row;
                    square.appendChild(rowLabel);
                }
                if (displayRow === 7) {
                    const colLabel = document.createElement('span');
                    colLabel.className = 'coord-col';
                    colLabel.textContent = COL_NAMES[col];
                    square.appendChild(colLabel);
                }

                // Last move highlight
                const lastMove = engine.getLastMove();
                if (lastMove) {
                    if ((row === lastMove.from.row && col === lastMove.from.col) ||
                        (row === lastMove.to.row && col === lastMove.to.col)) {
                        square.classList.add('last-move');
                    }
                }

                // Selected square highlight
                if (this.selectedSquare &&
                    row === this.selectedSquare.row && col === this.selectedSquare.col) {
                    square.classList.add('selected');
                }

                // Valid move indicators
                const validMove = this.validMoves.find(m => m.row === row && m.col === col);
                if (validMove) {
                    const targetPiece = engine.getPiece(row, col);
                    if (targetPiece || validMove.enPassant) {
                        square.classList.add('valid-capture');
                    } else {
                        square.classList.add('valid-move');
                    }
                }

                // Piece rendering
                const piece = engine.getPiece(row, col);
                if (piece) {
                    const pieceEl = document.createElement('span');
                    pieceEl.className = `piece ${piece.color}-piece`;
                    if (typeof getPieceHTML === 'function') {
                        pieceEl.innerHTML = getPieceHTML(piece.color, piece.type);
                    } else {
                        pieceEl.textContent = PIECE_SYMBOLS[piece.color][piece.type];
                    }
                    square.appendChild(pieceEl);
                    square.classList.add('has-piece');
                }

                // Click handler
                square.addEventListener('click', () => this.handleSquareClick(row, col, engine));

                this.boardEl.appendChild(square);
            }
        }
    }

    handleSquareClick(row, col, engine) {
        if (engine.gameOver) return;

        // If we have a selected piece and clicked a valid move
        if (this.selectedSquare) {
            const validMove = this.validMoves.find(m => m.row === row && m.col === col);
            if (validMove) {
                // Execute move
                if (this.onMoveCallback) {
                    this.onMoveCallback(
                        { row: this.selectedSquare.row, col: this.selectedSquare.col },
                        { row, col }
                    );
                }
                this.clearSelection();
                return;
            }
        }

        // Try to select a piece
        const piece = engine.getPiece(row, col);
        const canSelect = this.allowBothColors
            ? (piece && piece.color === engine.currentTurn)
            : (piece && piece.color === this.playerColor && piece.color === engine.currentTurn);

        if (canSelect) {
            this.selectedSquare = { row, col };
            this.validMoves = engine.getValidMoves(row, col);
            this.renderBoard(engine);
        } else {
            this.clearSelection();
            this.renderBoard(engine);
        }
    }

    clearSelection() {
        this.selectedSquare = null;
        this.validMoves = [];
    }

    updateCapturedPieces(engine) {
        const playerCapturedEl = document.getElementById('player-captured');
        const opponentCapturedEl = document.getElementById('opponent-captured');

        // Player captured = pieces the player has taken (stored in player's color array)
        const playerCaptured = engine.capturedPieces[this.playerColor];
        const opponentColor = this.playerColor === 'white' ? 'black' : 'white';
        const opponentCaptured = engine.capturedPieces[opponentColor];

        playerCapturedEl.innerHTML = this.renderCapturedHTML(playerCaptured);
        opponentCapturedEl.innerHTML = this.renderCapturedHTML(opponentCaptured);
    }

    renderCapturedHTML(pieces) {
        if (pieces.length === 0) return '';
        const sorted = [...pieces].sort((a, b) => PIECE_VALUES[b.type] - PIECE_VALUES[a.type]);
        return sorted.map(p => {
            const pieceContent = (typeof getPieceHTML === 'function')
                ? getPieceHTML(p.color, p.type)
                : PIECE_SYMBOLS[p.color][p.type];
            return `<span class="captured-piece" title="${p.type}">${pieceContent}</span>`;
        }).join('');
    }

    updateTurnIndicator(engine) {
        const indicator = document.getElementById('turn-indicator');
        const turnText = indicator.querySelector('.turn-text');

        if (engine.gameOver) {
            indicator.classList.remove('your-turn');
            turnText.textContent = '¡Juego terminado!';
            return;
        }

        const isYourTurn = engine.currentTurn === this.playerColor;
        indicator.classList.toggle('your-turn', isYourTurn);
        turnText.textContent = isYourTurn ? '¡Tu turno!' : 'Turno del oponente';
    }

    addMoveToHistory(engine) {
        const movesList = document.getElementById('moves-list');
        const history = engine.moveHistory;

        // Rebuild entire list for simplicity
        movesList.innerHTML = '';

        for (let i = 0; i < history.length; i += 2) {
            const moveNum = Math.floor(i / 2) + 1;
            const whiteMove = history[i];
            const blackMove = history[i + 1];
            const isLatest = (i === history.length - 1 || i + 1 === history.length - 1);

            const rowEl = document.createElement('div');
            rowEl.className = 'move-row';

            let html = `<span class="move-number">${moveNum}.</span>`;
            html += `<span class="move-white ${i === history.length - 1 ? 'move-latest' : ''}">${whiteMove.notation}</span>`;
            if (blackMove) {
                html += `<span class="move-black ${i + 1 === history.length - 1 ? 'move-latest' : ''}">${blackMove.notation}</span>`;
            }

            rowEl.innerHTML = html;
            movesList.appendChild(rowEl);
        }

        // Auto scroll to bottom
        movesList.scrollTop = movesList.scrollHeight;
    }

    showPromotionDialog(color, callback) {
        const modal = document.getElementById('promotion-modal');
        const options = document.getElementById('promotion-options');
        modal.classList.remove('hidden');

        const pieces = ['Q', 'R', 'B', 'N'];
        options.innerHTML = '';

        pieces.forEach(type => {
            const btn = document.createElement('button');
            btn.className = 'promo-option';
            if (typeof getPieceHTML === 'function') {
                btn.innerHTML = getPieceHTML(color, type);
            } else {
                btn.textContent = PIECE_SYMBOLS[color][type];
            }
            btn.addEventListener('click', () => {
                modal.classList.add('hidden');
                callback(type);
            });
            options.appendChild(btn);
        });
    }

    showGameOver(winner, playerColor, isLocalMode = false) {
        const modal = document.getElementById('game-over-modal');
        const title = document.getElementById('game-over-title');
        const message = document.getElementById('game-over-message');
        const icon = document.getElementById('game-over-icon');
        const rematchButton = document.getElementById('rematch-btn');
        const rematchStatus = document.getElementById('rematch-status');
        rematchButton.disabled = false;
        rematchStatus.classList.add('hidden');
        rematchStatus.textContent = '';

        if (isLocalMode) {
            icon.textContent = '👑';
            const winnerText = winner === 'white' ? 'BLANCAS' : 'NEGRAS';
            title.textContent = `¡VICTORIA DE LAS ${winnerText}!`;
            message.textContent = `¡El rey ha sido capturado! Fin de la partida.`;
        } else if (winner === playerColor) {
            icon.textContent = '👑';
            title.textContent = '¡VICTORIA!';
            message.textContent = '¡Has capturado al rey enemigo! ¡Felicidades!';
        } else if (winner === 'resign') {
            icon.textContent = '🏳️';
            title.textContent = 'Te has rendido';
            message.textContent = 'Has abandonado la partida.';
        } else if (winner === 'opponent-resign') {
            icon.textContent = '🎉';
            title.textContent = '¡VICTORIA!';
            message.textContent = '¡Tu oponente se ha rendido!';
        } else {
            icon.textContent = '💀';
            title.textContent = '¡DERROTA!';
            message.textContent = 'Tu rey ha sido capturado. ¡Mejor suerte la próxima!';
        }

        modal.classList.remove('hidden');
    }

    showDisconnect() {
        document.getElementById('disconnect-modal').classList.remove('hidden');
    }

    showDisconnectWaiting(seconds, onTimeout) {
        const modal = document.getElementById('disconnect-modal');
        const title = document.getElementById('disconnect-title');
        const msg = document.getElementById('disconnect-message');
        const timer = document.getElementById('disconnect-timer');
        const spinner = document.getElementById('disconnect-spinner');
        const icon = document.getElementById('disconnect-icon');

        title.textContent = 'Oponente Desconectado';
        msg.textContent = 'Tu oponente perdió la conexión. Esperando a que se reincorpore...';
        icon.textContent = '⏳';
        spinner.classList.remove('hidden');

        let remaining = seconds;
        timer.textContent = `Tiempo de espera: ${remaining}s`;
        modal.classList.remove('hidden');

        if (this._disconnectInterval) clearInterval(this._disconnectInterval);
        this._disconnectInterval = setInterval(() => {
            remaining--;
            if (remaining > 0) {
                timer.textContent = `Tiempo de espera: ${remaining}s`;
            } else {
                clearInterval(this._disconnectInterval);
                this._disconnectInterval = null;
                title.textContent = 'Tiempo Agotado';
                msg.textContent = 'El oponente no se reincorporó a la partida.';
                spinner.classList.add('hidden');
                icon.textContent = '🔌';
                timer.textContent = '';
                if (onTimeout) onTimeout();
            }
        }, 1000);
    }

    hideDisconnectModal() {
        if (this._disconnectInterval) {
            clearInterval(this._disconnectInterval);
            this._disconnectInterval = null;
        }
        document.getElementById('disconnect-modal').classList.add('hidden');
    }

    showRejoinBanner(roomCode) {
        const banner = document.getElementById('rejoin-banner');
        const codeEl = document.getElementById('rejoin-code');
        if (banner && codeEl) {
            codeEl.textContent = roomCode;
            banner.classList.remove('hidden');
        }
    }

    hideRejoinBanner() {
        const banner = document.getElementById('rejoin-banner');
        if (banner) banner.classList.add('hidden');
    }

    hideModals() {
        if (this._disconnectInterval) {
            clearInterval(this._disconnectInterval);
            this._disconnectInterval = null;
        }
        document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    }
}


// ==================== MULTIPLAYER MANAGER (WEBRTC + STUN) ====================
const PEER_CONFIG = {
    debug: 1,
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun3.l.google.com:19302' },
            { urls: 'stun:stun4.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
        ],
        sdpSemantics: 'unified-plan'
    }
};

class MultiplayerManager {
    constructor() {
        this.peer = null;
        this.conn = null;
        this.roomCode = null;
        this.heartbeatInterval = null;
        this.brokerKeepAlive = null;
        this.onConnectedCallback = null;
        this.onDataCallback = null;
        this.onDisconnectedCallback = null;
        this.onErrorCallback = null;

        // Auto-reconnect to broker when mobile tab wakes up or regains focus
        window.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && this.peer && !this.peer.destroyed && this.peer.disconnected) {
                console.log('Tab became visible, reconnecting peer broker...');
                try { this.peer.reconnect(); } catch (e) {}
            }
        });
        window.addEventListener('focus', () => {
            if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
                try { this.peer.reconnect(); } catch (e) {}
            }
        });
    }

    generateRoomCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }

    createRoom(existingCode = null) {
        return new Promise((resolve, reject) => {
            this.destroy();
            this.roomCode = existingCode || this.generateRoomCode();
            const peerId = 'ajedrez-papi-jhohan-' + this.roomCode;

            this.peer = new Peer(peerId, PEER_CONFIG);

            this.peer.on('open', (id) => {
                console.log('Room open and registered on broker:', this.roomCode);
                this.startBrokerKeepAlive();
                resolve(this.roomCode);
            });

            this.peer.on('disconnected', () => {
                console.warn('Host disconnected from broker; auto-reconnecting...');
                if (this.peer && !this.peer.destroyed) {
                    try { this.peer.reconnect(); } catch (e) {}
                }
            });

            this.peer.on('connection', (conn) => {
                console.log('Host: incoming guest connection');
                this.conn = conn;

                conn.on('open', () => {
                    console.log('Host: Data connection established and ready');
                    this.setupConnection();
                });

                conn.on('error', (err) => {
                    console.error('Host connection error:', err);
                });
            });

            this.peer.on('error', (err) => {
                console.error('Host peer error:', err);
                if (err.type === 'unavailable-id') {
                    if (existingCode) {
                        setTimeout(() => {
                            this.destroy();
                            this.createRoom(existingCode).then(resolve).catch(reject);
                        }, 1200);
                    } else {
                        this.destroy();
                        this.createRoom().then(resolve).catch(reject);
                    }
                } else {
                    reject(err);
                }
            });
        });
    }

    joinRoom(code, onProgress = null) {
        return new Promise((resolve, reject) => {
            const cleanCode = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
            if (cleanCode.length < 4) {
                return reject(new Error('El código debe tener al menos 4 caracteres.'));
            }

            this.destroy();
            this.roomCode = cleanCode;

            const targetId = 'ajedrez-papi-jhohan-' + cleanCode;
            this.peer = new Peer(undefined, PEER_CONFIG);

            let isResolved = false;
            let currentAttempt = 0;
            const maxAttempts = 8;
            let connectionTimeout = null;

            this.peer.on('disconnected', () => {
                if (this.peer && !this.peer.destroyed) {
                    try { this.peer.reconnect(); } catch (e) {}
                }
            });

            const cleanupAndReject = (errMsg) => {
                if (!isResolved) {
                    isResolved = true;
                    if (connectionTimeout) clearTimeout(connectionTimeout);
                    this.destroy();
                    reject(new Error(errMsg));
                }
            };

            const attemptConnect = () => {
                if (isResolved || !this.peer || this.peer.destroyed) return;
                currentAttempt++;

                if (onProgress) {
                    onProgress(currentAttempt, maxAttempts);
                }
                console.log(`Guest attempting connection (${currentAttempt}/${maxAttempts}) to:`, targetId);

                // Give each WebRTC attempt 4.5 seconds to establish candidate pairing
                try {
                    this.conn = this.peer.connect(targetId, {
                        reliable: true
                    });

                    this.conn.on('open', () => {
                        console.log('Guest: Connection successfully opened with host!');
                        if (!isResolved) {
                            isResolved = true;
                            if (connectionTimeout) clearTimeout(connectionTimeout);
                            this.setupConnection();
                            resolve();
                        }
                    });

                    this.conn.on('error', (err) => {
                        console.warn('Guest connection candidate error:', err);
                    });
                } catch (e) {
                    console.warn('Error starting connect:', e);
                }

                if (currentAttempt < maxAttempts) {
                    connectionTimeout = setTimeout(() => {
                        if (!isResolved) {
                            attemptConnect();
                        }
                    }, 4500);
                } else {
                    connectionTimeout = setTimeout(() => {
                        cleanupAndReject(`No se pudo conectar a la sala ${cleanCode}. Asegúrate de que el creador tenga la sala abierta en su pantalla.`);
                    }, 5000);
                }
            };

            this.peer.on('open', () => {
                attemptConnect();
            });

            this.peer.on('error', (err) => {
                console.warn('Guest peer error event:', err.type, err.message);
                if (err.type === 'peer-unavailable') {
                    // Host may still be registering on signaling server or backgrounded; retry if attempts remain
                    if (currentAttempt >= maxAttempts) {
                        cleanupAndReject(`Sala ${cleanCode} no encontrada. Verifica que tu amigo tenga la pantalla "Crear Sala" activa.`);
                    }
                } else if (!isResolved && currentAttempt >= maxAttempts) {
                    cleanupAndReject('Error de conexión: ' + (err.message || err.type));
                }
            });
        });
    }

    startBrokerKeepAlive() {
        this.stopBrokerKeepAlive();
        this.brokerKeepAlive = setInterval(() => {
            if (this.peer && !this.peer.destroyed) {
                if (this.peer.disconnected) {
                    console.log('Broker keepalive: peer was disconnected, reconnecting...');
                    try { this.peer.reconnect(); } catch (e) {}
                }
            }
        }, 8000);
    }

    stopBrokerKeepAlive() {
        if (this.brokerKeepAlive) {
            clearInterval(this.brokerKeepAlive);
            this.brokerKeepAlive = null;
        }
    }

    setupConnection() {
        if (!this.conn) return;

        // Keep connection alive on mobile devices with periodic ping
        this.startHeartbeat();

        this.conn.on('data', (data) => {
            // Heartbeat messages
            if (data && (data.type === '__ping__' || data.type === '__pong__')) {
                if (data.type === '__ping__') {
                    this.send({ type: '__pong__' });
                }
                return;
            }

            if (this.onDataCallback) {
                this.onDataCallback(data);
            }
        });

        this.conn.on('close', () => {
            console.log('P2P connection closed');
            this.stopHeartbeat();
            if (this.onDisconnectedCallback) {
                this.onDisconnectedCallback();
            }
        });

        this.conn.on('error', (err) => {
            console.error('P2P connection error:', err);
        });

        if (this.onConnectedCallback) {
            this.onConnectedCallback();
        }
    }

    startHeartbeat() {
        this.stopHeartbeat();
        this.heartbeatInterval = setInterval(() => {
            if (this.conn && this.conn.open) {
                this.send({ type: '__ping__' });
            }
        }, 3500);
    }

    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }

    send(data) {
        if (this.conn && this.conn.open) {
            try {
                this.conn.send(data);
            } catch (e) {
                console.error('Error sending P2P data:', e);
            }
        }
    }

    onConnected(callback) {
        this.onConnectedCallback = callback;
        if (this.conn && this.conn.open) {
            callback();
        }
    }

    onData(callback) {
        this.onDataCallback = callback;
    }

    onDisconnected(callback) {
        this.onDisconnectedCallback = callback;
    }

    onError(callback) {
        this.onErrorCallback = callback;
    }

    destroy() {
        this.stopHeartbeat();
        this.stopBrokerKeepAlive();
        if (this.conn) {
            try { this.conn.close(); } catch (e) {}
            this.conn = null;
        }
        if (this.peer) {
            try { this.peer.destroy(); } catch (e) {}
            this.peer = null;
        }
        this.roomCode = null;
    }
}


// ==================== TOAST ====================
function showToast(message, duration = 3000) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => {
        toast.classList.add('hidden');
    }, duration);
}


// ==================== SOUND EFFECTS (WEB AUDIO API) ====================
class SoundEffects {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    playMove() {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(260, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.08);
        } catch (e) {}
    }

    playCapture() {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(440, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.14);
            gain.gain.setValueAtTime(0.45, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.14);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.14);
        } catch (e) {}
    }

    playVictory() {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const notes = [261.63, 329.63, 392.00, 523.25];
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.value = freq;
                const startTime = this.ctx.currentTime + idx * 0.12;
                gain.gain.setValueAtTime(0.3, startTime);
                gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.35);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(startTime);
                osc.stop(startTime + 0.35);
            });
        } catch (e) {}
    }

    playDefeat() {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const notes = [392.00, 349.23, 311.13, 246.94];
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.value = freq;
                const startTime = this.ctx.currentTime + idx * 0.15;
                gain.gain.setValueAtTime(0.2, startTime);
                gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.3);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(startTime);
                osc.stop(startTime + 0.3);
            });
        } catch (e) {}
    }
}

// ==================== SESSION PERSISTENCE (REJOIN ACCIDENTAL DISCONNECT) ====================
const SESSION_KEY = 'ajedrez_papi_session';

function saveGameSession(data) {
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
            ...data,
            savedAt: Date.now()
        }));
    } catch (e) {}
}

function getGameSession() {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        // Valid for up to 45 minutes
        if (Date.now() - data.savedAt > 45 * 60 * 1000) {
            clearGameSession();
            return null;
        }
        return data;
    } catch (e) {
        return null;
    }
}

function clearGameSession() {
    try {
        sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
}


// ==================== APP CONTROLLER ====================
const SOCIAL_API_URL = 'https://ajedres-social-api.jhohanguadalupe.workers.dev';
const SOCIAL_SESSION_KEY = 'ajedres-social-session-v1';
const GOOGLE_CLIENT_ID = '679265288349-02rletutud34oq7rq3hfp7m4j8ii4a1k.apps.googleusercontent.com';

class App {
    constructor() {
        this.engine = new ChessEngine();
        this.ui = new ChessUI();
        this.mp = new MultiplayerManager();
        this.sound = new SoundEffects();
        this.playerColor = null;
        this.isCreator = false;
        this.isLocalMode = false;
        this.gameActive = false;
        this.pendingPromotion = null;
        this.guestProbeInterval = null;
        this.rematchRound = 0;
        this.rematchAccepted = false;
        this.opponentRematchAccepted = false;
        this.localRound = 0;
        this.socialSession = null;
        this.socialProfile = null;
        this.socialFriends = [];
        this.socialInboxTimer = null;
        this.socialRefreshBusy = false;
        this.notifiedInviteStatuses = new Set();
        this.googleButtonsReady = false;
    }

    init() {
        this.setupMenuListeners();
        this.setupGameListeners();
        this.setupSocialListeners();
        this.initializeSocial();
        this.checkActiveSession();
        this.checkUrlForRoom();
    }

    async socialRequest(path, { method = 'GET', body } = {}) {
        const headers = { 'content-type': 'application/json' };
        if (this.socialSession) headers.authorization = `Bearer ${this.socialSession}`;
        let response;
        try {
            response = await fetch(`${SOCIAL_API_URL}${path}`, {
                method,
                headers,
                body: body ? JSON.stringify(body) : undefined,
                cache: 'no-store'
            });
        } catch {
            if (window.location.protocol === 'file:') {
                throw new Error('Abriste el archivo directamente desde tu computadora. La cuenta solo funciona desde la página publicada o desde un servidor local.');
            }
            throw new Error('No se pudo conectar con el servidor de cuentas. Falta desplegar el Worker social y conectarlo a la base D1 de Cloudflare.');
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            if (response.status === 401 && path !== '/api/login' && path !== '/api/register') {
                this.socialSession = null;
                this.socialProfile = null;
                localStorage.removeItem(SOCIAL_SESSION_KEY);
                this.renderSocialAccount();
            }
            throw new Error(data.error || `Error de conexión (${response.status}).`);
        }
        return data;
    }

    setupSocialListeners() {
        document.getElementById('friends-menu-btn').addEventListener('click', () => {
            const panel = document.getElementById('social-panel');
            const opening = panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !opening);
            document.getElementById('friends-menu-btn').setAttribute('aria-expanded', String(opening));
            if (opening && this.socialSession) this.refreshSocialData();
        });

        document.getElementById('account-login-btn').addEventListener('click', () => this.submitSocialAuth('/api/login'));
        document.getElementById('account-register-btn').addEventListener('click', () => this.submitSocialAuth('/api/register'));
        document.getElementById('account-logout-btn').addEventListener('click', () => this.logoutSocialAccount());
        document.getElementById('friend-search-btn').addEventListener('click', () => this.searchSocialUsers());
        document.getElementById('friend-search-input').addEventListener('keydown', (event) => {
            if (event.key === 'Enter') this.searchSocialUsers();
        });
        this.initializeGoogleButtons();
    }

    initializeGoogleButtons() {
        const render = () => {
            const identity = window.google?.accounts?.id;
            if (!identity || this.googleButtonsReady) return false;
            identity.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: (response) => this.loginWithGoogle(response.credential),
                auto_select: false,
                context: 'signin'
            });
            for (const id of ['google-signin-button', 'google-link-button']) {
                const container = document.getElementById(id);
                if (!container) continue;
                identity.renderButton(container, {
                    type: 'standard',
                    theme: 'outline',
                    size: 'large',
                    text: id === 'google-link-button' ? 'continue_with' : 'signin_with',
                    shape: 'rectangular',
                    logo_alignment: 'left',
                    width: Math.min(320, Math.max(220, Math.floor(container.clientWidth || 280))),
                    locale: 'es'
                });
            }
            this.googleButtonsReady = true;
            return true;
        };
        if (render()) return;
        let attempts = 0;
        const timer = setInterval(() => {
            attempts++;
            if (render() || attempts >= 40) clearInterval(timer);
        }, 250);
    }

    async loginWithGoogle(credential) {
        const authMessage = document.getElementById(this.socialSession ? 'google-link-message' : 'google-auth-message');
        authMessage.textContent = this.socialSession ? 'Vinculando Google…' : 'Conectando con Google…';
        authMessage.classList.remove('error');
        try {
            const result = await this.socialRequest('/api/google/login', { method: 'POST', body: { credential } });
            this.socialSession = result.token;
            this.socialProfile = result.user;
            localStorage.setItem(SOCIAL_SESSION_KEY, result.token);
            authMessage.textContent = '';
            this.showSocialMessage('');
            this.renderSocialAccount();
            await this.refreshSocialData();
            if (this.socialInboxTimer) clearInterval(this.socialInboxTimer);
            this.socialInboxTimer = setInterval(() => this.refreshSocialData(), 6000);
            showToast(result.linked ? 'Google quedó vinculado a tu cuenta.' : result.created ? 'Cuenta creada con Google.' : `¡Hola, ${result.user.username}!`);
        } catch (error) {
            authMessage.textContent = error.message;
            authMessage.classList.add('error');
        }
    }

    async initializeSocial() {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && this.socialSession) this.refreshSocialData();
        });
        const savedToken = localStorage.getItem(SOCIAL_SESSION_KEY);
        if (!savedToken) {
            this.renderSocialAccount();
            return;
        }
        this.socialSession = savedToken;
        try {
            const data = await this.socialRequest('/api/me');
            this.socialProfile = data.user;
            this.socialFriends = data.friends || [];
            this.renderSocialAccount();
            await this.refreshSocialData();
            this.socialInboxTimer = setInterval(() => this.refreshSocialData(), 6000);
        } catch (error) {
            this.showSocialMessage(error.message, true);
        }
    }

    renderSocialAccount() {
        const loggedIn = Boolean(this.socialSession && this.socialProfile);
        document.getElementById('auth-section').classList.toggle('hidden', loggedIn);
        document.getElementById('signed-in-section').classList.toggle('hidden', !loggedIn);
        document.getElementById('account-summary').textContent = loggedIn
            ? `Conectado como ${this.socialProfile.username}`
            : 'Inicia sesión para buscar amigos';
        document.getElementById('account-name').textContent = loggedIn ? `@${this.socialProfile.username}` : '';
        const googleLinkSection = document.getElementById('google-link-section');
        if (googleLinkSection) googleLinkSection.classList.toggle('hidden', !loggedIn || Boolean(this.socialProfile.googleLinked));
        this.renderSocialFriends();
    }

    async submitSocialAuth(path) {
        const button = document.getElementById(path.endsWith('login') ? 'account-login-btn' : 'account-register-btn');
        const username = document.getElementById('account-username').value.trim();
        const password = document.getElementById('account-password').value;
        button.disabled = true;
        this.showSocialMessage(path.endsWith('login') ? 'Iniciando sesión…' : 'Creando cuenta…');
        try {
            const result = await this.socialRequest(path, { method: 'POST', body: { username, password } });
            this.socialSession = result.token;
            this.socialProfile = result.user;
            localStorage.setItem(SOCIAL_SESSION_KEY, result.token);
            document.getElementById('account-password').value = '';
            this.showSocialMessage('');
            this.renderSocialAccount();
            await this.refreshSocialData();
            if (this.socialInboxTimer) clearInterval(this.socialInboxTimer);
            this.socialInboxTimer = setInterval(() => this.refreshSocialData(), 6000);
            showToast(path.endsWith('login') ? `¡Hola, ${result.user.username}!` : '¡Cuenta creada! Ya puedes buscar amigos.');
        } catch (error) {
            this.showSocialMessage(error.message, true);
        } finally {
            button.disabled = false;
        }
    }

    async logoutSocialAccount() {
        try { await this.socialRequest('/api/logout', { method: 'POST' }); } catch (error) { console.warn(error); }
        if (this.socialInboxTimer) clearInterval(this.socialInboxTimer);
        this.socialInboxTimer = null;
        this.socialSession = null;
        this.socialProfile = null;
        this.socialFriends = [];
        localStorage.removeItem(SOCIAL_SESSION_KEY);
        document.getElementById('social-inbox').replaceChildren();
        document.getElementById('friend-search-results').replaceChildren();
        document.getElementById('inbox-badge').classList.add('hidden');
        this.renderSocialAccount();
        showToast('Sesión cerrada.');
    }

    showSocialMessage(message, isError = false) {
        const element = document.getElementById('account-message');
        element.textContent = message;
        element.classList.toggle('error', isError);
    }

    async refreshSocialData() {
        if (!this.socialSession || this.socialRefreshBusy) return;
        this.socialRefreshBusy = true;
        try {
            const [profile, inbox] = await Promise.all([
                this.socialRequest('/api/me'),
                this.socialRequest('/api/inbox')
            ]);
            this.socialProfile = profile.user;
            this.socialFriends = profile.friends || [];
            this.renderSocialAccount();
            this.renderSocialInbox(inbox);
        } catch (error) {
            console.warn('No se pudo actualizar el buzón social:', error.message);
        } finally {
            this.socialRefreshBusy = false;
        }
    }

    renderSocialFriends() {
        const list = document.getElementById('social-friends');
        if (!list) return;
        list.replaceChildren();
        if (!this.socialFriends.length) {
            const empty = document.createElement('p');
            empty.className = 'social-empty';
            empty.textContent = 'Aún no tienes amigos agregados.';
            list.appendChild(empty);
            return;
        }
        for (const friend of this.socialFriends) {
            const row = this.createSocialRow(friend.username);
            const inviteButton = this.createSocialButton('Invitar a jugar', 'primary', () => this.inviteSocialFriend(friend.username));
            row.actions.appendChild(inviteButton);
            list.appendChild(row.element);
        }
    }

    renderSocialInbox(inbox) {
        const list = document.getElementById('social-inbox');
        list.replaceChildren();
        const count = (inbox.requests || []).length + (inbox.incomingInvites || []).length;
        const badge = document.getElementById('inbox-badge');
        badge.textContent = String(count);
        badge.classList.toggle('hidden', count === 0);

        for (const request of inbox.requests || []) {
            const row = this.createSocialRow(`@${request.username} quiere ser tu amigo`);
            row.actions.append(
                this.createSocialButton('Aceptar', 'primary', () => this.respondFriendRequest(request.id, true)),
                this.createSocialButton('Rechazar', '', () => this.respondFriendRequest(request.id, false))
            );
            list.appendChild(row.element);
        }

        for (const invite of inbox.incomingInvites || []) {
            const row = this.createSocialRow(`@${invite.username} te invita a jugar`);
            row.actions.append(
                this.createSocialButton('Aceptar y jugar', 'primary', () => this.respondGameInvite(invite.id, true)),
                this.createSocialButton('Rechazar', '', () => this.respondGameInvite(invite.id, false))
            );
            list.appendChild(row.element);
        }

        for (const invite of inbox.outgoingInvites || []) {
            const stateText = invite.status === 'accepted' ? `@${invite.username} aceptó; conectando…` : `@${invite.username} rechazó la invitación`;
            const row = this.createSocialRow(stateText);
            list.appendChild(row.element);
            if (!this.notifiedInviteStatuses.has(invite.id)) {
                this.notifiedInviteStatuses.add(invite.id);
                if (invite.status === 'accepted') showToast(`${invite.username} aceptó. La partida empezará al conectarse.`);
            }
        }

        if (!list.children.length) {
            const empty = document.createElement('p');
            empty.className = 'social-empty';
            empty.textContent = 'Tu buzón está vacío por ahora.';
            list.appendChild(empty);
        }
    }

    createSocialRow(label) {
        const element = document.createElement('div');
        element.className = 'social-row';
        const name = document.createElement('span');
        name.className = 'social-row-name';
        name.textContent = label;
        const actions = document.createElement('div');
        actions.className = 'social-row-actions';
        element.append(name, actions);
        return { element, actions };
    }

    createSocialButton(label, variant, callback) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `social-action ${variant}`.trim();
        button.textContent = label;
        button.addEventListener('click', callback);
        return button;
    }

    async searchSocialUsers() {
        const query = document.getElementById('friend-search-input').value.trim();
        const results = document.getElementById('friend-search-results');
        results.replaceChildren();
        if (query.length < 2) {
            this.renderSearchMessage('Escribe al menos 2 caracteres.');
            return;
        }
        try {
            const data = await this.socialRequest(`/api/users/search?q=${encodeURIComponent(query)}`);
            for (const player of data.users) {
                const row = this.createSocialRow(`@${player.username}`);
                row.actions.appendChild(this.createSocialButton('Enviar solicitud', 'primary', async (event) => {
                    const button = event.currentTarget;
                    button.disabled = true;
                    try {
                        await this.socialRequest('/api/friends/requests', { method: 'POST', body: { username: player.username } });
                        button.textContent = 'Solicitud enviada';
                        showToast(`Solicitud enviada a ${player.username}.`);
                    } catch (error) {
                        button.disabled = false;
                        showToast(error.message);
                    }
                }));
                results.appendChild(row.element);
            }
            if (!data.users.length) this.renderSearchMessage('No encontramos jugadores con ese usuario.');
        } catch (error) {
            this.renderSearchMessage(error.message);
        }
    }

    renderSearchMessage(message) {
        const empty = document.createElement('p');
        empty.className = 'social-empty';
        empty.textContent = message;
        document.getElementById('friend-search-results').appendChild(empty);
    }

    async respondFriendRequest(requestId, accept) {
        try {
            await this.socialRequest('/api/friends/respond', { method: 'POST', body: { requestId, accept } });
            showToast(accept ? '¡Ahora son amigos!' : 'Solicitud rechazada.');
            await this.refreshSocialData();
        } catch (error) { showToast(error.message); }
    }

    async respondGameInvite(inviteId, accept) {
        try {
            const result = await this.socialRequest('/api/invites/respond', { method: 'POST', body: { inviteId, accept } });
            await this.refreshSocialData();
            if (!accept || !result.accepted) {
                showToast('Invitación rechazada.');
                return;
            }
            this.ui.showScreen('join-room-screen');
            document.getElementById('join-code-input').value = result.roomCode;
            showToast(`Conectando con ${result.fromUsername}…`);
            await this.handleJoinRoom(result.roomCode);
        } catch (error) { showToast(error.message); }
    }

    async inviteSocialFriend(username) {
        this.clearErrors();
        this.isLocalMode = false;
        this.ui.allowBothColors = false;
        this.isCreator = true;
        this.ui.showScreen('create-room-screen');
        document.getElementById('room-code-display').textContent = '------';
        document.querySelector('#create-room-screen .waiting-text').textContent = `Preparando una invitación para @${username}…`;
        try {
            const roomCode = await this.mp.createRoom();
            document.getElementById('room-code-display').textContent = roomCode;
            document.querySelector('#create-room-screen .waiting-text').textContent = `Invitación enviada a @${username}. Esperando que se conecte…`;
            this.mp.onConnected(() => this.startGame('white'));
            await this.socialRequest('/api/invites', { method: 'POST', body: { username, roomCode } });
            showToast(`Invitación enviada a ${username}. Mantén esta página abierta mientras responde.`);
        } catch (error) {
            this.mp.destroy();
            this.ui.showScreen('menu-screen');
            document.getElementById('social-panel').classList.remove('hidden');
            showToast(error.message);
        }
    }

    checkActiveSession() {
        const session = getGameSession();
        if (session && session.roomCode && session.engineState && !session.engineState.gameOver) {
            this.ui.showRejoinBanner(session.roomCode);
        } else {
            this.ui.hideRejoinBanner();
        }
    }

    checkUrlForRoom() {
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const roomParam = urlParams.get('room');
            if (roomParam) {
                const clean = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
                if (clean.length >= 4) {
                    const session = getGameSession();
                    if (session && session.roomCode === clean && !session.engineState.gameOver) {
                        showToast('Reincorporándote a tu partida...', 2500);
                        setTimeout(() => this.handleRejoin(), 400);
                        return;
                    }

                    this.ui.showScreen('join-room-screen');
                    const input = document.getElementById('join-code-input');
                    input.value = clean;
                    showToast('¡Código detectado desde el enlace! Conectando...', 3000);
                    setTimeout(() => {
                        this.handleJoinRoom(clean);
                    }, 800);
                }
            }
        } catch (e) {}
    }

    setupMenuListeners() {
        // Sound toggle
        const soundBtn = document.getElementById('sound-toggle-btn');
        const soundIcon = document.getElementById('sound-icon');
        if (soundBtn && soundIcon) {
            soundBtn.addEventListener('click', () => {
                const isEnabled = this.sound.toggle();
                soundIcon.textContent = isEnabled ? '🔊' : '🔇';
                showToast(isEnabled ? 'Sonido activado' : 'Sonido silenciado');
            });
        }

        // Rejoin banner actions
        const rejoinBtn = document.getElementById('rejoin-btn');
        if (rejoinBtn) {
            rejoinBtn.addEventListener('click', () => {
                this.handleRejoin();
            });
        }

        const rejoinDiscardBtn = document.getElementById('rejoin-discard-btn');
        if (rejoinDiscardBtn) {
            rejoinDiscardBtn.addEventListener('click', () => {
                clearGameSession();
                this.ui.hideRejoinBanner();
                showToast('Partida anterior descartada');
            });
        }

        // Create Room
        document.getElementById('create-room-btn').addEventListener('click', () => {
            this.handleCreateRoom();
        });

        // Join Room
        document.getElementById('join-room-btn').addEventListener('click', () => {
            this.ui.showScreen('join-room-screen');
        });

        // Local 2-Player Game
        const localBtn = document.getElementById('local-room-btn');
        if (localBtn) {
            localBtn.addEventListener('click', () => {
                this.startLocalGame();
            });
        }

        // Join Submit
        document.getElementById('join-submit-btn').addEventListener('click', () => {
            const code = document.getElementById('join-code-input').value;
            this.handleJoinRoom(code);
        });

        // Join input - enter key + auto uppercase
        document.getElementById('join-code-input').addEventListener('input', (e) => {
            e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        });

        document.getElementById('join-code-input').addEventListener('keyup', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('join-submit-btn').click();
            }
        });

        // Copy code
        document.getElementById('copy-code-btn').addEventListener('click', () => {
            const code = this.mp.roomCode;
            if (code) {
                if (navigator.clipboard) {
                    navigator.clipboard.writeText(code).then(() => {
                        const btn = document.getElementById('copy-code-btn');
                        btn.classList.add('copied');
                        btn.querySelector('.copy-text').textContent = '¡Copiado!';
                        btn.querySelector('.copy-icon').textContent = '✅';
                        setTimeout(() => {
                            btn.classList.remove('copied');
                            btn.querySelector('.copy-text').textContent = 'Copiar Código';
                            btn.querySelector('.copy-icon').textContent = '📋';
                        }, 2000);
                        showToast('Código copiado al portapapeles: ' + code);
                    }).catch(() => {
                        prompt('Copia este código para tu amigo:', code);
                    });
                } else {
                    prompt('Copia este código para tu amigo:', code);
                }
            }
        });

        // Copy direct link / Share natively on mobile
        const copyLinkBtn = document.getElementById('copy-link-btn');
        if (copyLinkBtn) {
            copyLinkBtn.addEventListener('click', async () => {
                const code = this.mp.roomCode;
                if (!code) return;
                const link = `${window.location.origin}${window.location.pathname}?room=${code}`;

                // On mobile phones, open native share sheet (WhatsApp, Messenger, etc.)
                if (navigator.share) {
                    try {
                        await navigator.share({
                            title: 'Ajedrez del Papi Jhohan',
                            text: `¡Entra a jugar ajedrez conmigo! Código: ${code}`,
                            url: link
                        });
                        showToast('¡Invitación compartida!');
                        return;
                    } catch (e) {
                        // User canceled or fallback to copy
                    }
                }

                if (navigator.clipboard) {
                    navigator.clipboard.writeText(link).then(() => {
                        copyLinkBtn.classList.add('copied');
                        copyLinkBtn.querySelector('.copy-text').textContent = '¡Enlace Copiado!';
                        copyLinkBtn.querySelector('.copy-icon').textContent = '✅';
                        setTimeout(() => {
                            copyLinkBtn.classList.remove('copied');
                            copyLinkBtn.querySelector('.copy-text').textContent = 'Copiar Enlace Directo';
                            copyLinkBtn.querySelector('.copy-icon').textContent = '🔗';
                        }, 2000);
                        showToast('¡Enlace copiado! Pégaselo a tu amigo para que entre con 1 toque.');
                    }).catch(() => {
                        prompt('Copia este enlace para tu amigo:', link);
                    });
                } else {
                    prompt('Copia este enlace para tu amigo:', link);
                }
            });
        }

        // Back buttons
        document.getElementById('back-btn-create').addEventListener('click', () => {
            this.mp.destroy();
            this.ui.showScreen('menu-screen');
            this.clearErrors();
            this.checkActiveSession();
        });

        document.getElementById('back-btn-join').addEventListener('click', () => {
            this.mp.destroy();
            this.ui.showScreen('menu-screen');
            this.clearErrors();
            document.getElementById('join-code-input').value = '';
            this.checkActiveSession();
        });

        // Back to menu from modals
        document.getElementById('back-to-menu-btn').addEventListener('click', () => {
            this.backToMenu();
        });

        document.getElementById('rematch-btn').addEventListener('click', () => {
            this.requestRematch();
        });

        document.getElementById('disconnect-menu-btn').addEventListener('click', () => {
            this.backToMenu();
        });
    }

    setupGameListeners() {
        // Resign
        document.getElementById('resign-btn').addEventListener('click', () => {
            if (this.gameActive && confirm('¿Estás seguro que quieres rendirte?')) {
                if (!this.isLocalMode) {
                    this.mp.send({ type: 'resign' });
                }
                this.gameActive = false;
                clearGameSession();
                this.ui.hideRejoinBanner();
                this.sound.playDefeat();
                this.ui.showGameOver('resign', this.playerColor, this.isLocalMode);
            }
        });

        // Move callback
        this.ui.onMoveCallback = (from, to) => {
            this.handleLocalMove(from, to);
        };

        // Multiplayer data
        this.mp.onData((data) => {
            this.handleRemoteData(data);
        });

        // Multiplayer disconnect with auto-recovery
        this.mp.onDisconnected(() => {
            if (this.gameActive && !this.isLocalMode) {
                console.log('Opponent connection dropped. Waiting for rejoin...');
                this.ui.showDisconnectWaiting(90, () => {
                    showToast('El oponente no se reincorporó.');
                });

                // If this is Guest, start background probe to reconnect to Host
                if (!this.isCreator && this.mp.roomCode) {
                    this.startGuestAutoReconnectProbe(this.mp.roomCode);
                }
            }
        });
    }

    startGuestAutoReconnectProbe(roomCode) {
        this.stopGuestProbe();
        let attempts = 0;
        this.guestProbeInterval = setInterval(async () => {
            if (!this.gameActive || (this.mp.conn && this.mp.conn.open)) {
                this.stopGuestProbe();
                return;
            }
            attempts++;
            if (attempts > 25) {
                this.stopGuestProbe();
                return;
            }
            console.log('Guest auto-probe reconnect, attempt:', attempts);
            try {
                await this.mp.joinRoom(roomCode);
                this.stopGuestProbe();
                this.mp.send({
                    type: '__rejoin_request__',
                    role: 'guest',
                    moveCount: this.engine.moveHistory.length
                });
            } catch (e) {
                // Host not reconnected yet; keep probing
            }
        }, 3500);
    }

    stopGuestProbe() {
        if (this.guestProbeInterval) {
            clearInterval(this.guestProbeInterval);
            this.guestProbeInterval = null;
        }
    }

    async handleRejoin() {
        const session = getGameSession();
        if (!session || !session.roomCode) {
            this.ui.hideRejoinBanner();
            return;
        }

        this.stopGuestProbe();

        // 1. Immediately restore local board and turn state
        this.engine.loadState(session.engineState);
        this.isCreator = session.isCreator;
        this.playerColor = session.playerColor;
        this.isLocalMode = false;
        this.gameActive = true;
        this.pendingPromotion = null;

        this.ui.setPlayerColor(this.playerColor);
        this.ui.clearSelection();
        this.ui.showScreen('game-screen');
        this.ui.renderBoard(this.engine);
        this.ui.updateTurnIndicator(this.engine);
        this.ui.updateCapturedPieces(this.engine);
        this.ui.addMoveToHistory(this.engine);
        this.ui.hideRejoinBanner();

        showToast('Reincorporándote a la sala ' + session.roomCode + '...', 3500);

        // 2. Re-establish WebRTC connection
        try {
            if (this.isCreator) {
                // Host reclaims room ID
                await this.mp.createRoom(session.roomCode);
                this.ui.showDisconnectWaiting(90, () => {
                    showToast('Esperando a que tu oponente se reincorpore...');
                });

                this.mp.onConnected(() => {
                    this.ui.hideDisconnectModal();
                    // Send full synchronized state to guest
                    this.mp.send({
                        type: '__sync_full_state__',
                        state: this.engine.getState(),
                        role: 'host'
                    });
                    showToast('¡Tu oponente está conectado!');
                    this.sound.playMove();
                });
            } else {
                // Guest connects to Host
                this.ui.showDisconnectWaiting(60, () => {
                    showToast('Esperando a que el anfitrión abra la sala.');
                });
                await this.mp.joinRoom(session.roomCode);
                this.mp.send({
                    type: '__rejoin_request__',
                    role: 'guest',
                    moveCount: this.engine.moveHistory.length
                });
            }
        } catch (err) {
            console.error('Error rejoining room:', err);
            showToast('Esperando que el otro jugador se conecte...');
        }
    }

    async handleCreateRoom() {
        this.clearErrors();
        this.isLocalMode = false;
        this.ui.allowBothColors = false;
        this.ui.showScreen('create-room-screen');
        document.getElementById('room-code-display').textContent = '------';

        try {
            const code = await this.mp.createRoom();
            document.getElementById('room-code-display').textContent = code;

            this.isCreator = true;

            this.mp.onConnected(() => {
                this.startGame('white');
            });

        } catch (err) {
            this.showError('create', 'Error al crear sala: ' + err.message);
        }
    }

    async handleJoinRoom(code) {
        this.clearErrors();
        this.isLocalMode = false;
        this.ui.allowBothColors = false;

        const clean = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
        if (clean.length < 4) {
            this.showError('join', 'Ingresa un código válido de al menos 4 caracteres');
            return;
        }

        const joinLoading = document.getElementById('join-loading');
        const joinBtn = document.getElementById('join-submit-btn');
        const loadingText = joinLoading.querySelector('p') || joinLoading;
        const originalText = loadingText.textContent;
        joinLoading.classList.remove('hidden');
        joinBtn.classList.add('hidden');

        try {
            await this.mp.joinRoom(clean, (attempt, max) => {
                loadingText.textContent = `Buscando sala ${clean}... (Intento ${attempt}/${max})`;
            });
            this.isCreator = false;
            this.startGame('black');
        } catch (err) {
            this.showError('join', err.message || 'Error al unirse a la sala');
            joinLoading.classList.add('hidden');
            joinBtn.classList.remove('hidden');
        } finally {
            loadingText.textContent = originalText;
        }
    }

    startLocalGame() {
        this.localRound = 1;
        this.beginLocalGame('white');
    }

    beginLocalGame(firstColor) {
        this.isLocalMode = true;
        this.ui.allowBothColors = true;
        this.playerColor = firstColor;
        this.engine.reset();
        this.gameActive = true;
        this.pendingPromotion = null;
        this.stopGuestProbe();
        clearGameSession();
        this.ui.hideModals();

        this.ui.setPlayerColor(firstColor);
        document.getElementById('opponent-name').textContent = `${firstColor === 'white' ? 'Negras' : 'Blancas'} (Jugador 2)`;
        document.getElementById('player-name').textContent = `${firstColor === 'white' ? 'Blancas' : 'Negras'} (Jugador 1)`;

        this.ui.clearSelection();
        this.ui.showScreen('game-screen');
        this.ui.renderBoard(this.engine);
        this.ui.updateTurnIndicator(this.engine);
        this.ui.updateCapturedPieces(this.engine);

        document.getElementById('moves-list').innerHTML = '';
        showToast(`⚔️ ¡Partida local iniciada! Empieza ${firstColor === 'white' ? 'Jugador 1' : 'Jugador 2'}.`);
    }

    startGame(color) {
        if (this.rematchRound === 0) this.rematchRound = 1;
        this.isLocalMode = false;
        this.ui.allowBothColors = false;
        this.playerColor = color;
        this.engine.reset();
        this.gameActive = true;
        this.pendingPromotion = null;
        this.stopGuestProbe();

        this.ui.hideModals();
        this.ui.hideDisconnectModal();
        this.ui.setPlayerColor(color);
        this.ui.clearSelection();
        this.ui.showScreen('game-screen');
        this.ui.renderBoard(this.engine);
        this.ui.updateTurnIndicator(this.engine);
        this.ui.updateCapturedPieces(this.engine);

        document.getElementById('moves-list').innerHTML = '';

        // Persist session
        saveGameSession({
            roomCode: this.mp.roomCode,
            isCreator: this.isCreator,
            playerColor: this.playerColor,
            isLocalMode: false,
            engineState: this.engine.getState()
        });

        showToast(`¡Partida iniciada! Juegas con las ${color === 'white' ? 'blancas' : 'negras'}`);
    }

    handleLocalMove(from, to) {
        if (!this.gameActive) return;

        // In multiplayer, must be player's turn
        if (!this.isLocalMode && this.engine.currentTurn !== this.playerColor) return;

        const piece = this.engine.getPiece(from.row, from.col);
        if (!piece) return;
        if (!this.isLocalMode && piece.color !== this.playerColor) return;
        if (piece.color !== this.engine.currentTurn) return;

        // Check if valid move
        const validMoves = this.engine.getValidMoves(from.row, from.col);
        const isValid = validMoves.some(m => m.row === to.row && m.col === to.col);
        if (!isValid) return;

        // Check for promotion
        if (this.engine.isPromotionMove(from, to)) {
            const promoColor = piece.color;
            this.ui.showPromotionDialog(promoColor, (promotionPiece) => {
                this.executeMove(from, to, promotionPiece);
            });
            return;
        }

        this.executeMove(from, to, null);
    }

    executeMove(from, to, promotionPiece) {
        const result = this.engine.makeMove(from, to, promotionPiece);
        if (!result) return;

        // Send to opponent if online
        if (!this.isLocalMode) {
            this.mp.send({
                type: 'move',
                from: { row: from.row, col: from.col },
                to: { row: to.row, col: to.col },
                promotionPiece: promotionPiece
            });
        }

        // Play sound
        if (result.gameOver) {
            if (this.isLocalMode || result.winner === this.playerColor) {
                this.sound.playVictory();
            } else {
                this.sound.playDefeat();
            }
        } else if (result.captured) {
            this.sound.playCapture();
        } else {
            this.sound.playMove();
        }

        // Update UI
        this.ui.clearSelection();
        this.ui.renderBoard(this.engine);
        this.ui.updateTurnIndicator(this.engine);
        this.ui.updateCapturedPieces(this.engine);
        this.ui.addMoveToHistory(this.engine);

        // Update persistent session
        if (!this.isLocalMode) {
            saveGameSession({
                roomCode: this.mp.roomCode,
                isCreator: this.isCreator,
                playerColor: this.playerColor,
                isLocalMode: false,
                engineState: this.engine.getState()
            });
        }

        // Check game over
        if (result.gameOver) {
            this.gameActive = false;
            clearGameSession();
            this.ui.hideRejoinBanner();
            setTimeout(() => {
                this.ui.showGameOver(result.winner, this.playerColor, this.isLocalMode);
            }, 700);
        }
    }

    handleRemoteData(data) {
        if (!data) return;

        if (data.type === 'rematch-accept') {
            if (data.round !== this.rematchRound) return;
            this.opponentRematchAccepted = true;
            this.updateRematchStatus();
            this.tryStartRematch();
        } else if (data.type === 'rematch-start') {
            if (this.isCreator || !Number.isInteger(data.round) || data.round <= this.rematchRound) return;
            this.rematchRound = data.round;
            const hostColor = data.round % 2 === 1 ? 'white' : 'black';
            this.rematchAccepted = false;
            this.opponentRematchAccepted = false;
            this.startGame(hostColor === 'white' ? 'black' : 'white');
        } else if (data.type === 'move') {
            this.handleRemoteMove(data);
        } else if (data.type === 'resign') {
            this.gameActive = false;
            clearGameSession();
            this.ui.hideRejoinBanner();
            this.sound.playVictory();
            this.ui.showGameOver('opponent-resign', this.playerColor, false);
        } else if (data.type === '__rejoin_request__') {
            // Opponent just rejoined! Send full authoritative state
            console.log('Opponent requested rejoin sync. Sending current state...');
            this.ui.hideDisconnectModal();
            this.mp.send({
                type: '__sync_full_state__',
                state: this.engine.getState(),
                role: this.isCreator ? 'host' : 'guest'
            });
            showToast('¡Tu oponente se ha reincorporado a la partida!', 3500);
            this.sound.playMove();
        } else if (data.type === '__sync_full_state__') {
            // We just rejoined and received the synchronized state
            console.log('Received full state synchronization');
            this.stopGuestProbe();
            this.engine.loadState(data.state);
            this.ui.renderBoard(this.engine);
            this.ui.updateTurnIndicator(this.engine);
            this.ui.updateCapturedPieces(this.engine);
            this.ui.addMoveToHistory(this.engine);
            this.ui.hideDisconnectModal();
            this.ui.hideRejoinBanner();
            showToast('¡Partida sincronizada! Sigues jugando en tu turno/espera.', 3500);
            this.sound.playMove();

            saveGameSession({
                roomCode: this.mp.roomCode,
                isCreator: this.isCreator,
                playerColor: this.playerColor,
                isLocalMode: false,
                engineState: this.engine.getState()
            });
        }
    }

    requestRematch() {
        if (this.isLocalMode) {
            this.localRound++;
            const firstColor = this.localRound % 2 === 1 ? 'white' : 'black';
            this.beginLocalGame(firstColor);
            return;
        }

        if (!this.mp.conn || !this.mp.conn.open) {
            showToast('No hay conexión con el otro jugador para iniciar la revancha.');
            return;
        }

        this.rematchAccepted = true;
        document.getElementById('rematch-btn').disabled = true;
        this.updateRematchStatus();
        this.mp.send({ type: 'rematch-accept', round: this.rematchRound });
        this.tryStartRematch();
    }

    updateRematchStatus() {
        const status = document.getElementById('rematch-status');
        if (!status) return;
        status.textContent = this.opponentRematchAccepted
            ? '¡Ambos aceptaron! Preparando la revancha…'
            : 'Esperando a que el otro jugador acepte…';
        status.classList.remove('hidden');
    }

    tryStartRematch() {
        if (!this.isCreator || !this.rematchAccepted || !this.opponentRematchAccepted) return;
        const nextRound = this.rematchRound + 1;
        this.rematchRound = nextRound;
        const hostColor = nextRound % 2 === 1 ? 'white' : 'black';
        this.rematchAccepted = false;
        this.opponentRematchAccepted = false;
        this.mp.send({ type: 'rematch-start', round: nextRound });
        this.startGame(hostColor);
    }

    handleRemoteMove(data) {
        if (!this.gameActive) return;

        const from = data.from;
        const to = data.to;
        const promotionPiece = data.promotionPiece;

        const result = this.engine.makeMove(from, to, promotionPiece);
        if (!result) {
            console.error('Invalid remote move received:', data);
            return;
        }

        // Play sound
        if (result.gameOver) {
            this.sound.playDefeat();
        } else if (result.captured) {
            this.sound.playCapture();
        } else {
            this.sound.playMove();
        }

        // Update UI
        this.ui.clearSelection();
        this.ui.renderBoard(this.engine);
        this.ui.updateTurnIndicator(this.engine);
        this.ui.updateCapturedPieces(this.engine);
        this.ui.addMoveToHistory(this.engine);

        // Update persistent session
        saveGameSession({
            roomCode: this.mp.roomCode,
            isCreator: this.isCreator,
            playerColor: this.playerColor,
            isLocalMode: false,
            engineState: this.engine.getState()
        });

        // Check game over
        if (result.gameOver) {
            this.gameActive = false;
            clearGameSession();
            this.ui.hideRejoinBanner();
            setTimeout(() => {
                this.ui.showGameOver(result.winner, this.playerColor, false);
            }, 700);
        }
    }

    showError(screen, message) {
        const errorId = screen === 'create' ? 'connection-error-create' : 'connection-error-join';
        const errorEl = document.getElementById(errorId);
        errorEl.textContent = message;
        errorEl.classList.remove('hidden');
    }

    clearErrors() {
        document.querySelectorAll('.error-message').forEach(el => {
            el.classList.add('hidden');
            el.textContent = '';
        });
    }

    backToMenu() {
        this.gameActive = false;
        this.isLocalMode = false;
        this.stopGuestProbe();
        clearGameSession();
        this.mp.destroy();
        this.ui.hideModals();
        this.ui.showScreen('menu-screen');
        this.clearErrors();
        this.checkActiveSession();
        document.getElementById('join-code-input').value = '';
        document.getElementById('join-loading').classList.add('hidden');
        document.getElementById('join-submit-btn').classList.remove('hidden');
    }
}


// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    const availableThemes = [
        'theme-cyan', 'theme-purple', 'theme-pink', 'theme-green',
        'theme-yellow', 'theme-red', 'theme-blue', 'theme-orange'
    ];
    const themeDots = document.querySelectorAll('.chess-theme-dot');
    const themeMeta = document.getElementById('theme-color-meta');
    let savedTheme = 'theme-yellow';
    try {
        const storedTheme = localStorage.getItem('jhohan_selected_theme');
        if (availableThemes.includes(storedTheme)) savedTheme = storedTheme;
    } catch (error) {
        // El selector sigue funcionando aunque el navegador bloquee localStorage.
    }

    const applyTheme = theme => {
        if (!availableThemes.includes(theme)) return;
        document.body.classList.remove(...availableThemes);
        document.body.classList.add(theme);
        themeDots.forEach(dot => {
            const isActive = dot.dataset.theme === theme;
            dot.classList.toggle('active', isActive);
            dot.setAttribute('aria-pressed', String(isActive));
        });
        if (themeMeta) {
            const themeColors = {
                'theme-cyan': '#00f2fe', 'theme-purple': '#9d4edd',
                'theme-pink': '#f72585', 'theme-green': '#39ff14',
                'theme-yellow': '#ffe600', 'theme-red': '#ff003c',
                'theme-blue': '#3a86ff', 'theme-orange': '#ff6b00'
            };
            themeMeta.setAttribute('content', themeColors[theme]);
        }
        try {
            localStorage.setItem('jhohan_selected_theme', theme);
        } catch (error) {
            // No hace falta guardar la preferencia para que el cambio visual funcione.
        }
    };

    applyTheme(savedTheme);
    themeDots.forEach(dot => dot.addEventListener('click', () => applyTheme(dot.dataset.theme)));

    const app = new App();
    app.init();
});
