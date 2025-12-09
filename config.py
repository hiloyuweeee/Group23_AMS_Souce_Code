# config.py - 数据库配置文件
import os
from dotenv import load_dotenv

# 加载环境变量（如果使用 .env 文件）
load_dotenv()


class Config:
    # MySQL 数据库配置
    MYSQL_HOST = os.getenv('MYSQL_HOST', 'localhost')
    MYSQL_PORT = int(os.getenv('MYSQL_PORT', 3306))
    MYSQL_USER = os.getenv('MYSQL_USER', 'root')
    MYSQL_PASSWORD = os.getenv('MYSQL_PASSWORD', 'password')
    MYSQL_DB = os.getenv('MYSQL_DB', 'airport_management')

    # Flask 配置
    SECRET_KEY = os.getenv('SECRET_KEY', 'airport_system_secret_key_2024')

    # SQLAlchemy 配置（如果使用ORM）
    SQLALCHEMY_DATABASE_URI = f'mysql+pymysql://{MYSQL_USER}:{MYSQL_PASSWORD}@{MYSQL_HOST}:{MYSQL_PORT}/{MYSQL_DB}'
    SQLALCHEMY_TRACK_MODIFICATIONS = False