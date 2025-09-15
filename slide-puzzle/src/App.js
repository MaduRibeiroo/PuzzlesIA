import React, { useState } from "react";
import "./App.css"; // ou remova se quiser colocar os estilos inline

const initialBoard = [1, 2, 3, 4, 5, 6, 7, 8, "*"];

const App = () => {
  const [board, setBoard] = useState(initialBoard);

  const handleClick = (index) => {
    const emptyIndex = board.indexOf("*");

    // Verifica se o número clicado está ao lado do espaço vazio
    const isAdjacent = (i1, i2) => {
      const x1 = i1 % 3,
        y1 = Math.floor(i1 / 3);
      const x2 = i2 % 3,
        y2 = Math.floor(i2 / 3);
      return Math.abs(x1 - x2) + Math.abs(y1 - y2) === 1;
    };

    if (isAdjacent(index, emptyIndex)) {
      const newBoard = [...board];
      [newBoard[index], newBoard[emptyIndex]] = [newBoard[emptyIndex], newBoard[index]];
      setBoard(newBoard);
    }
  };

  return (
    <div className="container">
      <h1>Slide Puzzle 3x3</h1>
      <div className="board">
        {board.map((cell, index) => (
          <div
            key={index}
            className={`cell ${cell === "*" ? "empty" : ""}`}
            onClick={() => handleClick(index)}
          >
            {cell}
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
