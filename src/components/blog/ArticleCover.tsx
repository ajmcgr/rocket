import type { BlogPost } from "@/content/blogMeta";
import { cn } from "@/lib/utils";

type Props = {
  post: BlogPost;
  className?: string;
  size?: "sm" | "lg";
  priority?: boolean;
};

/** Use the article's gradient image, with a plain gradient as a safe fallback. */
const ArticleCover = ({ post, className, priority = false }: Props) => {
  const { from, to, angle } = post.cover;
  const image = post.cover.image;

  if (image) {
    return (
      <div className={cn("relative overflow-hidden rounded-2xl bg-neutral-100", className)}>
        <img
          src={image}
          alt={post.title}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={cn("relative overflow-hidden rounded-2xl", className)}
      style={{ background: `linear-gradient(${angle}deg, ${from}, ${to})` }}
      aria-hidden
    />
  );
};

export default ArticleCover;
