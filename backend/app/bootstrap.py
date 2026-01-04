import argparse
import asyncio
from datetime import datetime, timezone
from sqlmodel import select
from .deps import init_db, AsyncSessionLocal
from .models import User
from .security import hash_password


async def seed_demo_user(user_id: str, username: str, name: str, password: str) -> None:
    """Create or refresh a demo user with the provided credentials."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        if user is None:
            user = User(
                id=user_id,
                username=username,
                name=name,
                password_hash=hash_password(password),
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
            session.add(user)
        else:
            user.name = name
            user.password_hash = hash_password(password)
            user.updated_at = datetime.now(timezone.utc)
        await session.commit()


async def main(args: argparse.Namespace) -> None:
    await init_db()
    if args.seed_demo:
        await seed_demo_user(
            user_id=args.demo_user_id,
            username=args.demo_username,
            name=args.demo_name,
            password=args.demo_password,
        )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Bootstrap database schema and seed demo user.")
    parser.add_argument("--skip-seed", action="store_true", help="Skip seeding the demo user")
    parser.add_argument("--demo-user-id", default="user-1", help="ID for the demo user")
    parser.add_argument("--demo-username", default="demo", help="Username for the demo user")
    parser.add_argument("--demo-name", default="Demo User", help="Display name for the demo user")
    parser.add_argument("--demo-password", default="demo", help="Password for the demo user")
    args = parser.parse_args()
    args.seed_demo = not args.skip_seed
    return args


if __name__ == "__main__":
    asyncio.run(main(parse_args()))
