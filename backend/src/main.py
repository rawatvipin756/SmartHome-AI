import os
import uuid

from dotenv import load_dotenv
from livekit import api
from fastapi import FastAPI, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from pydantic import BaseModel
from models import Property, Customer, Lead, Conversation
from database import SessionLocal
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI(title="SmartHome AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class LeadCreate(BaseModel):
    full_name: str
    phone: str | None = None
    email: str | None = None
    preferred_language: str = "english"

    listing_type: str | None = None
    preferred_location: str | None = None
    min_budget: float | None = None
    max_budget: float | None = None
    preferred_bedrooms: int | None = None
    preferred_amenities: list[str] | None = None
    purchase_timeline: str | None = None

class ConversationCreate(BaseModel):
    customer_id: int
    lead_id: int | None = None
    transcript: str
    summary: str | None = None
    call_duration: int | None = None
    language: str = "english"
    call_status: str = "completed"

class LeadUpdate(BaseModel):
    status: str

# Database session
def get_db():
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@app.get("/")
def home():
    return {"message": "SmartHome AI Backend is running!"}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {
            "status": "healthy",
            "database": "connected"
        }
    except Exception:
        raise HTTPException(
            status_code=503,
            detail={
                "status": "unhealthy",
                "database": "disconnected"
            }
        )


# Get all available properties
@app.get("/properties")
def get_properties(db: Session = Depends(get_db)):
    properties = (
        db.query(Property)
        .filter(Property.available == True)
        .all()
    )

    return [
        {
            "id": p.id,
            "title": p.title,
            "property_type": p.property_type,
            "listing_type": p.listing_type,
            "price": float(p.price),
            "location": p.location,
            "bedrooms": p.bedrooms,
            "bathrooms": p.bathrooms,
            "area_sqft": p.area_sqft,
            "amenities": p.amenities,
            "image_url": p.image_url,
            "available": p.available
        }
        for p in properties
    ]

@app.get("/properties/search")
def search_properties(
    location: str | None = Query(default=None, min_length=2, max_length=100),
    listing_type: str | None = Query(default=None,pattern="^(buy|rent)$"),
    bedrooms: int | None = Query(default=None, ge=1, le=10),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    amenities: list[str] | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db)
):

    if min_price is not None and max_price is not None:
      if min_price > max_price:
        raise HTTPException(
          status_code=422,
          detail="Minimum price cannot be greater than maximum price"
        )
    
    query = db.query(Property).filter(
        Property.available.is_(True)
    )

    if location:
        query = query.filter(
            Property.location.ilike(f"%{location}%")
        )

    if listing_type:
        query = query.filter(
            Property.listing_type.ilike(listing_type)
        )

    if bedrooms:
        query = query.filter(
            Property.bedrooms == bedrooms
        )

    if min_price is not None:
        query = query.filter(
            Property.price >= min_price
        )

    if max_price is not None:
        query = query.filter(
            Property.price <= max_price
        )

    if amenities:
      query = query.filter(
          Property.amenities.contains(amenities)
      )

    properties = query.limit(limit).all()

    return [
        {
            "id": p.id,
            "title": p.title,
            "property_type": p.property_type,
            "listing_type": p.listing_type,
            "price": float(p.price),
            "location": p.location,
            "bedrooms": p.bedrooms,
            "bathrooms": p.bathrooms,
            "area_sqft": p.area_sqft,
            "amenities": p.amenities,
            "image_url": p.image_url,
            "available": p.available
        }
        for p in properties
    ]

#@app.post("/leads")
def create_lead(data: LeadCreate, db: Session = Depends(get_db)):

    # Check whether customer already exists
    customer = None

    if data.phone:
        customer = db.query(Customer).filter(
            Customer.phone == data.phone
        ).first()

    # Create customer if not found
    if not customer:
        customer = Customer(
            full_name=data.full_name,
            phone=data.phone,
            email=data.email,
            preferred_language=data.preferred_language
        )

        db.add(customer)
        db.flush()

    # Create lead
    lead = Lead(
        customer_id=customer.id,
        listing_type=data.listing_type,
        preferred_location=data.preferred_location,
        min_budget=data.min_budget,
        max_budget=data.max_budget,
        preferred_bedrooms=data.preferred_bedrooms,
        preferred_amenities=data.preferred_amenities,
        purchase_timeline=data.purchase_timeline
    )

    db.add(lead)
    db.commit()

    db.refresh(lead)

    return {
        "message": "Lead created successfully",
        "customer_id": customer.id,
        "lead_id": lead.id,
        "status": lead.status
    }

#@app.get("/leads")
def get_leads(db: Session = Depends(get_db)):

    leads = db.query(Lead).order_by(
        Lead.created_at.desc()
    ).all()

    result = []

    for lead in leads:
        customer = db.query(Customer).filter(
            Customer.id == lead.customer_id
        ).first()

        result.append({
            "lead_id": lead.id,
            "customer_id": lead.customer_id,
            "customer_name": customer.full_name if customer else None,
            "phone": customer.phone if customer else None,
            "email": customer.email if customer else None,
            "listing_type": lead.listing_type,
            "location": lead.preferred_location,
            "min_budget": float(lead.min_budget) if lead.min_budget is not None else None,
            "max_budget": float(lead.max_budget) if lead.max_budget is not None else None,
            "bedrooms": lead.preferred_bedrooms,
            "amenities": lead.preferred_amenities,
            "timeline": lead.purchase_timeline,
            "status": lead.status,
            "created_at": lead.created_at
        })

    return result


#@app.post("/conversations")
def create_conversation(
    data: ConversationCreate,
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(
        Customer.id == data.customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    if data.lead_id is not None:
        lead = db.query(Lead).filter(
            Lead.id == data.lead_id,
            Lead.customer_id == data.customer_id
        ).first()

        if not lead:
            raise HTTPException(
                status_code=404,
                detail="Lead not found for this customer"
            )

    conversation = Conversation(
        customer_id=data.customer_id,
        lead_id=data.lead_id,
        transcript=data.transcript,
        summary=data.summary,
        call_duration=data.call_duration,
        language=data.language,
        call_status=data.call_status
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    return {
        "message": "Conversation saved successfully",
        "conversation_id": conversation.id,
        "customer_id": conversation.customer_id,
        "lead_id": conversation.lead_id
    }

#@app.get("/conversations")
def get_conversations(db: Session = Depends(get_db)):

    conversations = db.query(Conversation).order_by(
        Conversation.created_at.desc()
    ).all()

    result = []

    for conversation in conversations:

        customer = db.query(Customer).filter(
            Customer.id == conversation.customer_id
        ).first()

        result.append({
            "conversation_id": conversation.id,
            "customer_id": conversation.customer_id,
            "customer_name": customer.full_name if customer else None,
            "lead_id": conversation.lead_id,
            "transcript": conversation.transcript,
            "summary": conversation.summary,
            "call_duration": conversation.call_duration,
            "language": conversation.language,
            "call_status": conversation.call_status,
            "created_at": conversation.created_at
        })

    return result

#@app.patch("/leads/{lead_id}")
def update_lead(
    lead_id: int,
    data: LeadUpdate,
    db: Session = Depends(get_db)
):
    allowed_statuses = [
        "new",
        "contacted", 
        "interested",
        "converted",
        "closed"
    ]

    if data.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid lead status"
        )

    lead = db.query(Lead).filter(
        Lead.id == lead_id
    ).first()

    if not lead:
        raise HTTPException(
            status_code=404,
            detail="Lead not found"
        )

    lead.status = data.status

    db.commit()
    db.refresh(lead)

    return {
        "message": "Lead status updated successfully",
        "lead_id": lead.id,
        "status": lead.status
    }

@app.post("/livekit/token")
def create_livekit_token():
    api_key = os.getenv("LIVEKIT_API_KEY")
    api_secret = os.getenv("LIVEKIT_API_SECRET")
    livekit_url = os.getenv("LIVEKIT_URL")

    if not api_key or not api_secret or not livekit_url:
        raise HTTPException(
            status_code=500,
            detail="LiveKit credentials are not configured"
        )

    room_name = f"smarthome-{uuid.uuid4().hex[:12]}"
    identity = f"user-{uuid.uuid4().hex[:8]}"

    token = (
        api.AccessToken(api_key, api_secret)
        .with_identity(identity)
        .with_name("Guest")
        .with_grants(
            api.VideoGrants(
                room_join=True,
                room=room_name,
                can_publish=True,
                can_subscribe=True,
            )
        )
        .with_room_config(
            api.RoomConfiguration(
                agents=[
                    api.RoomAgentDispatch(agent_name="my-agent")
                ]
            )
        )
    )

    return {
        "server_url": livekit_url,
        "participant_token": token.to_jwt(),
        "room_name": room_name,
    }