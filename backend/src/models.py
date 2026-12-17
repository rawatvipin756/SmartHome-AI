from sqlalchemy import (
    Column, Integer, String, Numeric, Boolean,
    Text, ARRAY, DateTime, ForeignKey
)
from sqlalchemy.sql import func
from sqlalchemy.dialects.postgresql import ARRAY

from database import Base


class Property(Base):
    __tablename__ = "properties"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    property_type = Column(String(50))
    listing_type = Column(String(20))
    price = Column(Numeric(12, 2), nullable=False)
    location = Column(String(255), nullable=False)
    bedrooms = Column(Integer)
    bathrooms = Column(Integer)
    area_sqft = Column(Integer)
    amenities = Column(ARRAY(Text))
    image_url = Column(Text)
    available = Column(Boolean, default=True)
    created_at = Column(DateTime, server_default=func.current_timestamp())

class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    phone = Column(String(20), unique=True)
    email = Column(String(150))
    preferred_language = Column(String(30), default="english")
    created_at = Column(DateTime, server_default=func.current_timestamp())


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"))
    listing_type = Column(String(20))
    preferred_location = Column(String(255))
    min_budget = Column(Numeric(12, 2))
    max_budget = Column(Numeric(12, 2))
    preferred_bedrooms = Column(Integer)
    preferred_amenities = Column(ARRAY(Text))
    purchase_timeline = Column(String(50))
    status = Column(String(30), default="new")
    created_at = Column(DateTime, server_default=func.current_timestamp())

class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"))
    lead_id = Column(Integer, ForeignKey("leads.id"))
    transcript = Column(Text)
    summary = Column(Text)
    call_duration = Column(Integer)
    language = Column(String(30))
    call_status = Column(String(30), default="completed")
    created_at = Column(DateTime, server_default=func.current_timestamp())

