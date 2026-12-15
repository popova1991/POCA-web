import { useState } from "react";

import dogImg from "../img/dog.jpg";
import dog2Img from "../img/dog2.jpg";
import { graphqlPageOrder, graphqlPages } from "../data/graphqlPages";

export default function GraphQL({ setPage }) {
    const [hoveredCard, setHoveredCard] = useState(null);

    const clockedPages = new Set(
        graphqlPageOrder.filter((key) => key !== "graphql_playground")
    );

    const cards = [
        {
            image: dogImg,
            hoverImage: dog2Img,
            clickable: false,
        },

        ...graphqlPageOrder.map((key) => ({
            title: graphqlPages[key].title,
            page: key,
            clickable: true,
            inProgress: clockedPages.has(key),
        })),
    ];

    return (
        <>
            <div className="subpage-header">
                <button
                    className="back-btn"
                    onClick={() => setPage("main")}
                >
                    ←
                </button>

                <h1>
                    GraphQL
                </h1>
            </div>

            <main className="system-analysis-main">
                <div className="cards">
                    {cards.map((card, index) => (
                        <div
                            key={card.title || index}
                            className={`card ${
                                card.clickable
                                    ? "card-clickable"
                                    : "card-info"
                            }`}
                            onClick={
                                card.clickable
                                    ? () => setPage(card.page)
                                    : undefined
                            }
                            onMouseEnter={() => setHoveredCard(index)}
                            onMouseLeave={() => setHoveredCard(null)}
                        >
                            {card.inProgress && (
                                <span
                                    className="card-status-clock"
                                    title="Статья в работе"
                                    aria-label="Статья в работе"
                                >
                                    🕐
                                </span>
                            )}

                            {card.image && (
                                <img
                                    src={
                                        hoveredCard === index &&
                                        card.hoverImage
                                            ? card.hoverImage
                                            : card.image
                                    }
                                    alt={
                                        card.title ||
                                        "GraphQL"
                                    }
                                    className="card-image"
                                />
                            )}

                            {card.title && (
                                <h2>
                                    {card.title}
                                </h2>
                            )}

                            {card.description && (
                                <p>
                                    {card.description}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            </main>
        </>
    );
}
