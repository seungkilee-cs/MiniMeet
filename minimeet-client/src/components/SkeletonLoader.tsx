import React from "react";
import "../style/AdvancedFeatures.css";

interface SkeletonLoaderProps {
    type: "text" | "avatar" | "button" | "card" | "table-row";
    count?: number;
    className?: string;
    style?: React.CSSProperties;
}

const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
    type,
    count = 1,
    className = "",
    style,
}) => {
    const renderSkeleton = (key: number) => {
        switch (type) {
            case "text":
                return <div key={key} className={`skeleton skeleton-text ${className}`} style={style} />;
            case "avatar":
                return <div key={key} className={`skeleton skeleton-avatar ${className}`} style={style} />;
            case "button":
                return <div key={key} className={`skeleton skeleton-button ${className}`} style={style} />;
            case "card":
                return <div key={key} className={`skeleton skeleton-card ${className}`} style={style} />;
            case "table-row":
                return (
                    <div key={key} className={`skeleton skeleton-table-row ${className}`} style={{ height: "40px", width: "100%", marginBottom: "8px", ...style }} />
                );
            default:
                return <div key={key} className={`skeleton ${className}`} style={style} />;
        }
    };

    return (
        <>
            {Array.from({ length: count }).map((_, i) => renderSkeleton(i))}
        </>
    );
};

export default SkeletonLoader;
